import threading


class OperationCancelled(Exception):
    """Raised when a job's cancel_event has been set."""


CancelEvent = threading.Event | None

# How often tight loops poll the event (every N iterations).
CANCEL_CHECK_EVERY = 1000

DEFAULT_MESSAGE = "Operation cancelled by user"


def check_cancelled(cancel_event: CancelEvent, message: str = DEFAULT_MESSAGE) -> None:
    """Raise OperationCancelled if the event is set. Safe to call with None.

    The ErrorMessage is not emitted here. video_processor() catches the
    exception and emits it exactly once, so nested layers or worker threads
    that all notice the cancellation can't produce duplicate messages.
    """
    if cancel_event is not None and cancel_event.is_set():
        raise OperationCancelled(message)


def check_cancelled_every(
    cancel_event: CancelEvent, i: int, every: int = CANCEL_CHECK_EVERY
) -> None:
    """Throttled check for tight loops: only polls when i % every == 0."""
    if i % every == 0:
        check_cancelled(cancel_event)
