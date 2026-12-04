# Full Custom UI Primitives

**Updated for:** `v0.4.0`

DataPro Admin Panel intentionally avoids native browser form widgets (`<select>`, `<input type="checkbox">`, `window.confirm()`, `window.alert()`) so every control looks consistent across Windows, Linux, macOS, and Android Termux browsers in both dark and light modes.

## Components

- `apps/web/src/components/forms/CustomSelect.tsx` — Keyboard-accessible dropdown (`combobox` / `listbox`) with `motion/react` animation, optional icons, and subtitles.
- `apps/web/src/components/forms/CustomCheckbox.tsx` — Custom checkbox (`role="checkbox"`) supporting checked and indeterminate states.
- `apps/web/src/components/forms/CustomSwitch.tsx` — Animated toggle switch (`role="switch"`).
- `apps/web/src/components/navigation/CustomTabs.tsx` — Animated segmented tab control using `motion` shared `layoutId`.
- `apps/web/src/components/dialogs/CustomModal.tsx` — Accessible modal overlay with `Escape` key and backdrop click dismissal.
- `apps/web/src/components/dialogs/ConfirmDialog.tsx` — Destructive confirmation dialog replacing native `window.confirm()`.
- `apps/web/src/components/common/CustomToast.tsx` & `apps/web/src/stores/toastStore.ts` — Floating notification stack.
