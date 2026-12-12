import concurrent.futures
import itertools
import os
import pickle
import shutil
import subprocess
import threading
import time
from collections.abc import Generator
from uuid import uuid4

import matplotlib.pyplot as plt
import numpy as np
import psutil
import tqdm
from joblib import Parallel, delayed
from moviepy import VideoFileClip

from custom_logger import CustomLogger
from ffmpeg_helper import FfmpegHelper
from models import (
    CustomCallback,
    VideoProcessingArgs,
    VideoProcessingData,
)
from notifier import Notifier


class FrameProcessor:
    @staticmethod
    def multiply_colors(
        frame: np.ndarray,
        dimmed_scenes: list[tuple[int, int, float]],
        current_frame: int,
    ) -> np.ndarray:
        for start, end, factor in dimmed_scenes:
            if start <= current_frame < end:
                return np.clip(frame * factor, 0, 255).astype("uint8")
        return frame

    @staticmethod
    def calculate_max_without_outliers_single_frame(frame: np.ndarray) -> np.ndarray:
        q75, q25 = np.percentile(frame, [75, 25])
        iqr = q75 - q25
        mask = np.logical_and((q25 - 1.5 * iqr) <= frame, frame <= (q75 + 1.5 * iqr))
        threshold_frames = frame * mask
        max_no_outliers_frame = np.max(threshold_frames, axis=(0, 1))
        return max_no_outliers_frame

    @staticmethod
    def process_frame(
        frame: np.ndarray, prev_frame: np.ndarray | None
    ) -> tuple[np.ndarray, np.ndarray, np.ndarray, float]:
        max_frame = np.max(frame, axis=(0, 1))
        avg_frame = np.mean(frame, axis=(0, 1))
        max_no_outliers_frame = (
            FrameProcessor.calculate_max_without_outliers_single_frame(frame)
        )

        if prev_frame is None:
            prev_frame = frame

        diff_frame = np.subtract(frame.astype(int), prev_frame.astype(int))
        diff_value = np.mean(np.abs(diff_frame))

        return max_frame, max_no_outliers_frame, avg_frame, diff_value

    @staticmethod
    def process_frame_parallel(
        frame: np.ndarray, prev_frame: np.ndarray | None
    ) -> tuple[np.ndarray, np.ndarray, np.ndarray, float]:
        with concurrent.futures.ThreadPoolExecutor() as executor:
            max_frame = executor.submit(np.max, frame, axis=(0, 1)).result()
            avg_frame = executor.submit(np.mean, frame, axis=(0, 1)).result()
            max_no_outliers_frame = executor.submit(
                FrameProcessor.calculate_max_without_outliers_single_frame, frame
            ).result()
            if prev_frame is None:
                prev_frame = frame
            diff_frame = executor.submit(
                np.subtract, frame.astype(int), prev_frame.astype(int)
            ).result()
            diff_value = executor.submit(np.mean, np.abs(diff_frame)).result()
        return max_frame, max_no_outliers_frame, avg_frame, diff_value

    @staticmethod
    def process_clip_parallel(
        notifier: Notifier, clip: VideoFileClip
    ) -> tuple[list[np.ndarray], list[np.ndarray], list[np.ndarray], list[float]]:
        cores = psutil.cpu_count(logical=False)
        batch_size = 8

        notifier.basic(f"Using {batch_size} batch size, {cores} cores available...")

        with Parallel(n_jobs=batch_size):
            results = []
            frame_generator = clip.iter_frames(with_times=True)
            prev_frame = None
            total_frames = int(clip.fps * clip.duration)

            pbar = tqdm.tqdm(total=total_frames, desc="Processing frames")

            while True:
                batch = list(itertools.islice(frame_generator, batch_size))
                if not batch:
                    break
                batch_jobs = [
                    (frame, prev_frame if i > 0 else frame)
                    for i, (t, frame) in enumerate(batch)
                ]
                batch_results = Parallel(n_jobs=batch_size)(
                    delayed(FrameProcessor.process_frame_parallel)(*job)
                    for job in batch_jobs
                )

                results.extend(batch_results)
                prev_frame = batch[-1][1]
                pbar.update(len(batch))

        pbar.close()
        max_values, max_no_outliers_values, avg_values, diff_values = zip(*results)
        return max_values, max_no_outliers_values, avg_values, diff_values

    @staticmethod
    def frame_generator(
        clip: VideoFileClip, start: int, end: int
    ) -> Generator[np.ndarray]:
        start_frame = int(start)
        end_frame = int(end)
        for i, frame in enumerate(clip.iter_frames()):
            if i < start_frame:
                continue
            if i >= end_frame:
                break
            yield frame


class StatisticsCalculator:
    @staticmethod
    def calculate_mean_without_outliers(values: list[np.ndarray]) -> float:
        q75, q25 = np.percentile(values, [75, 25])
        iqr = q75 - q25
        threshold_values = [
            x for x in values if ((q25 - 1.5 * iqr) <= np.max(x) <= (q75 + 1.5 * iqr))
        ]
        return np.mean([np.max(val) for val in threshold_values])

    @staticmethod
    def calculate_fn_per_frame_group(
        max_values: list[np.ndarray], fn=np.max, frames: int = 6
    ) -> list[np.ndarray]:
        fn_over_frame_group = []
        for i in range(0, len(max_values), frames):
            frames_to_average = max_values[i : i + 6]
            max_frame = fn(frames_to_average, axis=0)
            fn_over_frame_group.append(max_frame)
        return fn_over_frame_group


class EpilepsyAnalyzer:
    @staticmethod
    def calculate_epilepsy_risk(
        notifier: Notifier,
        range_avg_values: list[np.ndarray],
        range_diff_values: list[float],
        dim_multiplier: float,
    ) -> bool:
        abs_sum_diffs = range_diff_values
        abs_luminescance = np.mean(range_avg_values, axis=1)

        frame_count = len(abs_sum_diffs)
        abs_sum_diffs = np.array(abs_sum_diffs)
        flash_count = np.sum(abs_sum_diffs > 20)
        flash_count_corrected = np.sum(abs_sum_diffs > (20 / dim_multiplier))

        is_flash = abs_sum_diffs > (20 / dim_multiplier)
        flash_indices = np.where(is_flash)[0]
        flash_diffs = np.diff(flash_indices)
        close_flash_count = np.sum(flash_diffs < 9)

        flash_count_below_160 = np.sum(
            (abs_sum_diffs > 20)
            & (
                (np.array(abs_luminescance[:-1]) < 160)
                | (np.array(abs_luminescance[1:]) < 160)
            )
        )
        dimmed_160 = 160 / dim_multiplier
        flash_count_below_160_corrected = np.sum(
            (abs_sum_diffs > (20 / dim_multiplier))
            & (
                (np.array(abs_luminescance[:-1]) < dimmed_160)
                | (np.array(abs_luminescance[1:]) < dimmed_160)
            )
        )
        risk_mean = np.mean(abs_sum_diffs)
        risk_stddev = np.std(abs_sum_diffs)

        rate = lambda count: float(count / frame_count) if frame_count else 0.0

        lines = [
            f"Epileptic risk: mean={float(risk_mean):.1f}, stddev={float(risk_stddev):.1f}",
            f"Flashes: {rate(flash_count):.2f} ({flash_count}/{frame_count} frames)",
            f"Flashes (<160): {rate(flash_count_below_160):.2f} ({flash_count_below_160}/{frame_count} frames)",
            f"Pre dim flashes: {rate(flash_count_corrected):.2f} ({flash_count_corrected}/{frame_count} frames)",
            f"Pre dim flashes (<160): {rate(flash_count_below_160_corrected):.2f} ({flash_count_below_160_corrected}/{frame_count} frames)",
            f"Pre dim flashes (<9 frames apart): {rate(close_flash_count):.2f} ({close_flash_count}/{frame_count} frames)",
        ]

        notifier.basic("\n".join(lines))

        if risk_mean > 10 or flash_count >= 3:
            return True
        return False


class TimeConverter:
    @staticmethod
    def time_to_frame(time_str: str) -> int:
        if ":" in time_str:
            minutes, seconds = map(float, time_str.split(":"))
        else:
            minutes = 0
            seconds = float(time_str)
        return int((minutes * 60 + seconds) * 24)

    @staticmethod
    def frame_to_time(frame_num: int) -> str:
        minutes = frame_num // (24 * 60)
        seconds = (frame_num / 24) % 60
        return f"{minutes:02d}:{seconds:.2f}"


class CacheManager:
    @staticmethod
    def load_values(
        notifier: Notifier, input_file: str, clip: VideoFileClip
    ) -> tuple[list[np.ndarray], list[np.ndarray], list[np.ndarray], list[float]]:
        notifier.basic("Starting analysis...")

        cache_file = f"{input_file}_max_avg_and_diff_values.pkl"

        if os.path.exists(cache_file):
            notifier.basic("Cached!")
            with open(cache_file, "rb") as f:
                processed_values = pickle.load(f)
                if len(processed_values) == 3:
                    max_values, avg_values, diff_values = processed_values
                    max_no_outliers_values = max_values
                else:
                    max_values, max_no_outliers_values, avg_values, diff_values = (
                        processed_values
                    )
        else:
            notifier.basic("Not cached! Calculating params now...")
            max_values, max_no_outliers_values, avg_values, diff_values = (
                FrameProcessor.process_clip_parallel(notifier, clip)
            )
            notifier.basic("Done calculating! Caching...")
            with open(cache_file, "wb") as f:
                pickle.dump(
                    (max_values, max_no_outliers_values, avg_values, diff_values), f
                )
            notifier.basic(f"Cached! Delete {cache_file} to clear it.")

        notifier.basic("Loaded max, avg and diff values!")
        return max_values, max_no_outliers_values, avg_values, diff_values


class PlotManager:
    @staticmethod
    def plot_values(
        notifier: Notifier,
        output_file: str,
        max_values_per_n_frames: list[np.ndarray],
        avg_values_per_n_frames: list[np.ndarray],
        max_no_outliers_values_per_n_frames: list[np.ndarray],
        group_size: int = 6,
    ) -> None:
        plot_filename = output_file.replace(".mkv", "_dimmed_scenes_plot.png")
        plt.plot(
            [x * group_size / 24 for x in range(len(max_values_per_n_frames))],
            [np.max(val) for val in max_values_per_n_frames],
            label="Max",
        )
        plt.plot(
            [
                x * group_size / 24
                for x in range(len(max_no_outliers_values_per_n_frames))
            ],
            [np.max(val) for val in max_no_outliers_values_per_n_frames],
            label="Max (no outliers)",
        )
        plt.plot(
            [x * group_size / 24 for x in range(len(avg_values_per_n_frames))],
            [np.mean(val) for val in avg_values_per_n_frames],
            label="Avg",
        )
        plt.title("Max, max no outliers, and avg frame value per quarter second")
        plt.legend()

        plt.savefig(plot_filename)
        notifier.download(plot_filename)
        # plt.show()

    @staticmethod
    def plot_dimmed_scenes(
        notifier: Notifier,
        dimmed_scenes_timestamps: list[tuple[str, str, str]],
        filename: str,
    ) -> None:
        start_times = [start for start, _, _ in dimmed_scenes_timestamps]
        end_times = [end for _, end, _ in dimmed_scenes_timestamps]
        dim_factors = [float(factor) for _, _, factor in dimmed_scenes_timestamps]

        start_times_seconds = [
            int(min_sec.split(":")[0]) * 60 + float(min_sec.split(":")[1])
            for min_sec in start_times
        ]
        end_times_seconds = [
            int(min_sec.split(":")[0]) * 60 + float(min_sec.split(":")[1])
            for min_sec in end_times
        ]

        durations = [
            end - start for start, end in zip(start_times_seconds, end_times_seconds)
        ]

        plt.figure(figsize=(10, 6))
        for start, duration, factor in zip(start_times_seconds, durations, dim_factors):
            plt.bar(x=start, height=factor, width=duration, align="edge", alpha=0.7)

        original_ticks = plt.xticks()[0]
        new_ticks = np.arange(
            min(original_ticks),
            max(original_ticks) + 1,
            (max(original_ticks) - min(original_ticks)) / (len(original_ticks) * 3 - 1),
        )
        new_labels = [f"{int(s // 60)}:{int(s % 60):02d}" for s in new_ticks]
        plt.xticks(ticks=new_ticks, labels=new_labels, rotation=45, ha="right")
        plt.xlabel("Time (minutes:seconds)")
        plt.ylabel("Dim Factor")
        plt.title("Dimmed Scenes Visualization")
        plt.savefig(filename)
        notifier.download(filename)
        plt.close()


class SceneAnalyzer:
    @staticmethod
    def find_dark_and_dimmed_ranges(
        notifier: Notifier, max_values: list[np.ndarray], threshold: float
    ) -> list[tuple[int, int]]:
        start_timer = time.time()
        dark_and_dimmed_ranges = []
        count = 0
        start_time = 0
        for i, value in enumerate(max_values):
            if np.max(value) < threshold:
                if count == 0:
                    start_time = i
                count += 1
            else:
                if count >= 15:
                    dark_and_dimmed_ranges.append((start_time, i))
                count = 0
        if count >= 15:
            dark_and_dimmed_ranges.append((start_time, len(max_values)))
        end_timer = time.time()
        notifier.basic(
            f"Time taken by find_dark_and_dimmed_ranges (iterative): {(end_timer - start_timer) * 1000} milliseconds"
        )
        return dark_and_dimmed_ranges

    @staticmethod
    def filter_and_print_range_characteristics(
        notifier: Notifier,
        max_values: list[np.ndarray],
        avg_values: list[np.ndarray],
        diff_values: list[float],
        dark_and_dimmed_ranges: list[tuple[int, int]],
    ) -> list[tuple[int, int, float]]:
        dimmed_ranges = []
        for start, end in dark_and_dimmed_ranges:
            range_max_values = max_values[int(start) : int(end)]
            range_avg_values = avg_values[int(start) : int(end)]
            range_diff_values = diff_values[int(start + 1) : int(end)]
            result = SceneAnalyzer.get_and_print_single_range_characteristics(
                notifier,
                start,
                end,
                range_max_values,
                range_avg_values,
                range_diff_values,
            )
            if result:
                dimmed_ranges.append(result)
        return dimmed_ranges

    @staticmethod
    def get_and_print_single_range_characteristics(
        notifier: Notifier,
        start: int,
        end: int,
        range_max_values: list[np.ndarray],
        range_avg_values: list[np.ndarray],
        range_diff_values: list[float],
    ) -> tuple[int, int, float] | None:
        notifier.basic(
            f"Possible dark or dimmed time range: {TimeConverter.frame_to_time(start)} - {TimeConverter.frame_to_time(end)} minutes"
        )
        avg_value = np.mean([np.max(val) for val in range_max_values])
        max_value = np.max([np.max(val) for val in range_max_values])
        mean_value_no_outliers = StatisticsCalculator.calculate_mean_without_outliers(
            range_max_values
        )
        min_value = np.min([np.min(val) for val in range_max_values])
        variance = np.var([np.var(val) for val in range_max_values])
        notifier.basic(
            f"Average value: {avg_value:.2f}, Max value: {max_value}, Min value: {min_value}, Mean without Outliers: {mean_value_no_outliers}, Variance: {variance:.2f}"
        )
        if len(range_max_values) > 0:
            filtered_values = [
                x
                for x in range_max_values
                if isinstance(x, np.ndarray) and x.shape == (3,)
            ]
            if len(filtered_values) > 0:
                notifier.basic(
                    f"Variance between channels: {[round(var, 2) for var in np.var(filtered_values, axis=0)]}"
                )

        is_epileptic = EpilepsyAnalyzer.calculate_epilepsy_risk(
            notifier, range_avg_values, range_diff_values, 256 / avg_value
        )
        if is_epileptic:
            notifier.basic(
                f"Likely dimmed scene! Undimming range:  ({start}, {end}, {256 / avg_value:.2f})"
            )
            return start, end, 256 / avg_value
        else:
            notifier.basic(
                f"Likely NOT dimmed scene, just dark! If it was, dim range:  ({start}, {end}, {256 / avg_value:.2f})"
            )
            return None

    @staticmethod
    def get_dimmed_scenes(
        notifier: Notifier,
        output_file: str,
        input_file: str,
        show_plot: bool,
        threshold: float,
    ) -> list[tuple[int, int, float]]:
        clip = VideoFileClip(input_file)
        max_values, max_no_outliers_values, avg_values, diff_values = (
            CacheManager.load_values(notifier, input_file, clip)
        )
        n_frames = 1
        max_values_per_n_frames = StatisticsCalculator.calculate_fn_per_frame_group(
            max_values, np.max, n_frames
        )
        max_no_outliers_values_values_per_n_frames = (
            StatisticsCalculator.calculate_fn_per_frame_group(
                max_no_outliers_values, np.max, n_frames
            )
        )
        avg_values_per_n_frames = StatisticsCalculator.calculate_fn_per_frame_group(
            avg_values, np.mean, n_frames
        )

        if show_plot:
            PlotManager.plot_values(
                notifier=notifier,
                output_file=output_file,
                max_values_per_n_frames=max_values_per_n_frames,
                avg_values_per_n_frames=avg_values_per_n_frames,
                max_no_outliers_values_per_n_frames=max_no_outliers_values_values_per_n_frames,
                group_size=n_frames,
            )
            return []

        notifier.basic(f"Shape of max_values: {len(max_values)} {len(max_values[0])}")
        dark_and_dimmed_ranges = SceneAnalyzer.find_dark_and_dimmed_ranges(
            notifier, max_values, threshold
        )
        dimmed_ranges = SceneAnalyzer.filter_and_print_range_characteristics(
            notifier, max_values, avg_values, diff_values, dark_and_dimmed_ranges
        )
        return dimmed_ranges

    @staticmethod
    def get_dim_factor(
        notifier: Notifier, input_file: str, start: int, end: int
    ) -> float:
        clip = VideoFileClip(input_file)
        max_values, max_no_outliers_values, avg_values, diff_values = (
            CacheManager.load_values(notifier, input_file, clip)
        )
        range_values = max_values[int(start) : int(end)]
        avg_value = np.mean([np.max(val) for val in range_values])
        dim_factor = 256 / avg_value
        SceneAnalyzer.filter_and_print_range_characteristics(
            notifier, max_values, avg_values, diff_values, [(int(start), int(end))]
        )
        notifier.basic(f"Dim factor auto calculated: {dim_factor}")
        return dim_factor

    @staticmethod
    def get_all_dimmed_scenes(
        notifier: Notifier, output_file: str, input_file: str, show_plot: bool
    ) -> list[tuple[int, int, float]]:
        thresholds = [150, 190, 230]
        dimmed_scenes = []
        thresholds.sort()
        for threshold in thresholds:
            notifier.basic(
                f"---------CALCULATING FOR DIM PERCENT >= {((256 - threshold) / 256):.2f}----------------"
            )
            dimmed_scenes.extend(
                SceneAnalyzer.get_dimmed_scenes(
                    notifier, output_file, input_file, show_plot, threshold
                )
            )
        return dimmed_scenes


class VideoProcessor:
    @staticmethod
    def process_video(
        notifier: Notifier,
        input_file: str,
        output_file: str,
        dimmed_scenes: list[tuple[int, int, float]],
    ) -> None:
        logger = CustomLogger(notifier=notifier)
        clip: VideoFileClip = VideoFileClip(input_file)
        clip = clip.transform(
            lambda gf, t: FrameProcessor.multiply_colors(
                gf(t), dimmed_scenes, int(t * clip.fps)
            )
        )
        print("OUTPUT FILE: ", output_file)
        clip.write_videofile(
            output_file, codec="libx264", audio_codec="aac", threads=4, logger=logger
        )

    @staticmethod
    def copy_subtitles(
        notifier: Notifier, input_video_file: str, output_file: str
    ) -> None:
        subtitle_file = (
            output_file.rsplit(".", 1)[0]
            + "_subtitled."
            + output_file.rsplit(".", 1)[1]
        )

        print("SUBTITLED FILE: ", subtitle_file)

        try:
            command = [
                "ffmpeg",
                "-y",
                "-i",
                output_file,
                "-i",
                input_video_file,
                "-map",
                "0:v",
                "-map",
                "0:a",
                "-map",
                "1:s",
                "-c",
                "copy",
                "-c:s",
                "copy",
                subtitle_file,
            ]


            # subprocess.run(command, check=True)
            returncode = notifier.stream_ffmpeg(command)
            if returncode != 0:
                notifier.basic(f"FFmpeg subtitle copy exited with code {returncode}; keeping original output.")
                return

            if not os.path.exists(subtitle_file):
                notifier.basic("No subtitled file was produced; keeping original output.")
                return

            shutil.move(subtitle_file, output_file)
            notifier.basic("Subtitles added successfully, video and audio preserved.")

            shutil.move(subtitle_file, output_file)
            notifier.basic("Subtitles added successfully, video and audio preserved.")
        except subprocess.CalledProcessError as e:
            notifier.basic(f"Failed to add subtitles: {e}")


def process_input(notifier: Notifier, args: VideoProcessingArgs) -> None:
    output_file = os.path.join(args.output_dir, f"{args.output_file}_{uuid4()}.mkv")
    if args.only_plot:
        SceneAnalyzer.get_dimmed_scenes(
            notifier, output_file, args.input_file, args.only_plot, 0
        )
    else:
        if args.custom_scene:
            start, end, factor = args.custom_scene
            start, end = (
                TimeConverter.time_to_frame(str(start)),
                TimeConverter.time_to_frame(str(end)),
            )
            factor = (
                float(str(factor))
                if float(str(factor)) > 0.0
                else SceneAnalyzer.get_dim_factor(notifier, args.input_file, start, end)
            )
            dimmed_scenes = [(start, end, factor)]
        else:
            dimmed_scenes = SceneAnalyzer.get_all_dimmed_scenes(
                notifier, args.output_dir, args.input_file, args.only_plot
            )

        dimmed_scenes_timestamps = [
            (
                TimeConverter.frame_to_time(start),
                TimeConverter.frame_to_time(end),
                f"{factor:.2f}",
            )
            for start, end, factor in dimmed_scenes
        ]
        notifier.basic(
            f"Dimmed scenes (start time, stop time, dim factor): {dimmed_scenes_timestamps}"
        )

        plot_filename = output_file.replace(".mkv", "_dimmed_scenes_plot.png")
        PlotManager.plot_dimmed_scenes(
            notifier, dimmed_scenes_timestamps, plot_filename
        )
        VideoProcessor.process_video(
            notifier, args.input_file, output_file, dimmed_scenes
        )
        VideoProcessor.copy_subtitles(notifier, args.input_file, output_file)
        notifier.download(output_file)

    # FIXME: Handle Cancellation and Emit


def video_processor(
    callback: CustomCallback,
    cancel_event: threading.Event | None,
    args: VideoProcessingData,
) -> None:
    _, file_extension = os.path.splitext(args.input_file)
    notifier = Notifier(callback)
    notifier.basic(f"Processing {args.input_file}")

    ffmpeg_helper = FfmpegHelper(args.input_file, notifier)
    output_file = args.output_file or ffmpeg_helper.get_video_title() + file_extension

    args = VideoProcessingArgs(
        input_file=args.input_file,
        output_file=output_file,
        output_dir=args.output_dir,
        only_plot=args.only_plot,
        custom_scene=args.custom_scene,
        thumbnail=args.thumbnail,
    )

    process_input(notifier=notifier, args=args)
    print({"args": args})
