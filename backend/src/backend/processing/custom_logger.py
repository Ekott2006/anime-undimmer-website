from uuid import uuid4

from proglog import ProgressBarLogger

from backend.processing.notifier import Notifier


class CustomLogger(ProgressBarLogger):
    def __init__(self, notifier: Notifier, custom_desc: str = ""):
        super().__init__()
        self.notifier = notifier
        self.custom_name = uuid4().hex
        self.custom_desc = custom_desc

    def callback(self, **changes):
        # Handle parameter changes
        for parameter, value in changes.items():
            self.notifier.basic(str(value))

    def bars_callback(self, bar, attr, value, old_value=None):
        # Report progress as percentage
        total = self.bars[bar]["total"]
        percentage = (float(value) / float(total)) * 100 if total else 0
        self.notifier.progress(
            progress_id=self.custom_name,
            value=percentage,
            description=self.custom_desc or attr,
        )
