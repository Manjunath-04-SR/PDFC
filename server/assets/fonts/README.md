# Optional bundled fonts

Drop TrueType fonts here to control exactly which font the **Word → PDF**
JS renderer embeds (highest priority, overrides system fonts). Use these names:

```
Regular.ttf
Bold.ttf
Italic.ttf
BoldItalic.ttf
```

If this folder is empty, the app auto-detects a system font instead
(Arial on Windows, Liberation/DejaVu on Linux, Arial/Helvetica on macOS).
If no font is found at all, it falls back to the standard PDF fonts with
character transliteration.

Good free, redistributable choices: **DejaVu Sans** or **Noto Sans**
(broad Unicode coverage including many non-Latin scripts).
