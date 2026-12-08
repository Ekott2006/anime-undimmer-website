import { HttpValidationError, ValidationError } from "~/api";
import { toast } from "~/components/ui/toast";


function formatLoc(loc: ValidationError["loc"]): string {
    if (!loc || loc.length === 0) {
        return "request";
    }
    const parts = loc[0] === "body" && loc.length > 1 ? loc.slice(1) : loc;
    return parts.map(String).join(".") || "request";
}

export function formatErrorForToast(
    error: HttpValidationError | unknown,
    fallback = "Request failed"
): { message: string; completeError: string } {
    const completeError =
        typeof error === "string"
            ? error
            : JSON.stringify(error ?? null, null, 2);

    if (error && typeof error === "object" && "detail" in error) {
        const detail = (error as HttpValidationError).detail;

        if (Array.isArray(detail) && detail.length > 0) {
            const message = detail
                .map((item) => `${formatLoc(item.loc)}: ${item.msg}`)
                .join("\n");
            return { message, completeError };
        }

        //@ts-ignore
        if (typeof detail === "string" && detail.trim()) {
            return { message: detail, completeError };
        }
    }

    if (error && typeof error === "object" && "message" in error && typeof error.message === "string") {
        return { message: error.message, completeError };
    }

    if (typeof error === "string" && error.trim()) {
        return { message: error, completeError };
    }

    return { message: fallback, completeError };
}

export function httpErrorToast(props: { error: HttpValidationError | unknown }) {
    const result = formatErrorForToast(props.error)
    errorToast({title: "Request Failed", ...result})
}

export function errorToast(props: { title: string, message: string; completeError: string }) {
    const { title, message, completeError } = props
    toast.error(<div>
        <h1 class="text-lg text-red-400">{title}</h1>
        <h2 class="text-base">{message}</h2>
        <p>{completeError}</p>
    </div>)
}
