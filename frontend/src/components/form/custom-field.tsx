import {
    type FormStore,
    useField,
    type ValidPath,
} from "@formisch/solid/v2";
import { type ComponentProps, createMemo, omit, Show } from "solid-js";
import * as v from "valibot";
import { Field as FormField, FieldLabel } from "~/components/ui/field";
import { Checkbox, type CheckboxProps } from "~/components/ui/checkbox";
import { Input, type InputProps } from "~/components/ui/input";

type SchemaInput<TSchema extends v.GenericSchema<any, any>> =
    v.InferInput<TSchema>;

type FieldOrientation = ComponentProps<typeof FormField>["orientation"];

type BaseFieldInputProps<
    TSchema extends v.GenericSchema<any, any>,
    TPath extends ValidPath<SchemaInput<TSchema>, any>,
> = {
    of: FormStore<TSchema>;
    path: TPath;
    label: string;
    orientation?: FieldOrientation;
};

type FieldInputProps<
    TSchema extends v.GenericSchema<any, any>,
    TPath extends ValidPath<SchemaInput<TSchema>, any>,
> =
    | (BaseFieldInputProps<TSchema, TPath> &
        Omit<InputProps, "value" | "checked" | "id"> & { kind?: "input" })
    | (BaseFieldInputProps<TSchema, TPath> &
        Omit<CheckboxProps, "value" | "checked" | "id"> & { kind: "checkbox" });


export const FieldInput = <
    TSchema extends v.GenericSchema<any, any>,
    TPath extends ValidPath<SchemaInput<TSchema>, any>,
>(
    props: FieldInputProps<TSchema, TPath>,
) => {
    const field = useField(props.of, { path: props.path });
    const id = createMemo(() => String(field.path[0]!));

    const controlProps = () =>
        omit(props, "of", "path", "label", "orientation", "kind");


    const renderCheckbox = () => {
        const setChecked = field.onInput as (value: boolean) => void;
        return (
            <Checkbox
                id={id()}
                name={id()}
                checked={field.input as boolean ?? false}
                onCheckedChange={(checked) => setChecked(checked === true)}
                aria-invalid={field.errors ? "true" : undefined}
            />
        );
    };

    const renderFileInput = (rest: InputProps) => (
        <Input
            {...field.props}
            {...rest}
            id={id()}
            name={id()}
            type="file"
        />
    );

    const renderNumberInput = (rest: InputProps) => {
        return (
            <Input
                {...field.props}
                {...omit(rest, "type", "onInput")}
                type="number"
                value={field.input ? String(field.input) : ""}
                aria-invalid={field.errors ? "true" : undefined}
                onInput={undefined}
                onValueChange={value => {
                    const setFieldValue = field.onInput as (val: number | undefined) => void;
                    setFieldValue(Number.isNaN(value) ? undefined : Number(value));
                }}
            />
        );
    };

    const renderTextInput = (rest: InputProps) => {
        return (
            <Input
                {...field.props}
                type={rest.type ?? "text"}
                id={id()}
                name={id()}
                value={field.input as string ?? ""}
                onValueChange={field.onInput as (x: string) => void}
                aria-invalid={field.errors ? "true" : undefined}
            />

        );
    };

    const renderControl = () => {
        if (props.kind === "checkbox") {
            return renderCheckbox();
        }

        const rest = controlProps() as InputProps;
        if (rest.type === "file") {
            return renderFileInput(rest);
        }
        if (rest.type === "number") {
            return renderNumberInput(rest);
        }
        return renderTextInput(rest);
    };

    return (
        <FormField orientation={props.orientation}>
            <Show when={props.label}>
                {(text) => <FieldLabel for={id()}>{text()}</FieldLabel>}
            </Show>

            {renderControl()}

            <Show when={field.errors}>
                {(errors) => <p class="text-sm text-destructive">{errors()[0]}</p>}
            </Show>
        </FormField>
    );
};
