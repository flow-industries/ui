# Fields

A field is a name, a box and, sometimes, a line of help. The name is the question and what goes in the box is the answer, so they must never look alike, and an empty box must never look answered.

```tsx
<FieldGroup>
  <Field>
    <FieldLabel htmlFor="user">User ID</FieldLabel>
    <Input id="user" placeholder="Any" />
  </Field>
  <Field>
    <FieldLabel htmlFor="slower">Slower than</FieldLabel>
    <InputGroup>
      <InputGroupInput id="slower" inputMode="numeric" placeholder="Any" />
      <InputGroupAddon align="inline-end">ms</InputGroupAddon>
    </InputGroup>
  </Field>
  <Button type="submit">Show requests</Button>
</FieldGroup>
```

## How it looks

| Part | Size | Weight | Color |
| --- | --- | --- | --- |
| Label | `text-sm` | Medium | Foreground; destructive when the field is invalid |
| What the person typed or chose | `text-sm` | Regular | Foreground, even when it is wrong |
| Placeholder, unit, help | `text-sm` | Regular | Muted |
| Error | `text-sm` | Regular | Destructive |

On phones the label, the box and its unit are all `text-base`: iOS zooms in on smaller text.

- **The components already do this.** Don't pass size, weight or color classes to `FieldLabel`, `Label` or a field. A label that is smaller, thinner or greyer than the text in its box reads as a caption of it.
- **Label above the box,** on the same left edge as the box, the button and the panel. 8px to its own box (`Field`), 20px to the next field (`FieldGroup`), so each label clearly belongs to the box below it.
- **Beside it only for a switch, checkbox or radio,** with `orientation="horizontal"`.
- **Every control in a column is the same width and height,** the submit button included.

## What it says

- **Label:** a short noun in sentence case, tied to its control with `htmlFor`. No colon, no "(optional)" on most of a form's fields: mark whichever kind is rarer.
- **Units go in the box,** beside the number, not in the label.
- **Placeholder:** an example, or what leaving it empty means ("Any"). Never the label's job, and never something that could be a real answer, like `0`.
- **Known answers are a `Select`,** not a box to type into.
- **Monospace** only for a value people compare character by character, never for its placeholder.
- **Search** in a toolbar is the exception: its symbol and placeholder name it, with an `aria-label`.

Facts are the other way round. In a list of facts nobody edits, the value is the content, so the name is muted and the value is foreground.
