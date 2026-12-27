// Derived display-only initials; an empty optional name uses the TaskFlow mark.
export function profileInitials(userName) {
    const words = typeof userName === "string" ? userName.trim().split(/\s+/u).filter(Boolean) : [];
    if (!words.length) return "TF";
    const selected = words.length === 1 ? words : [words[0], words.at(-1)];
    return selected
        .map((word) => {
            // Preserve complete graphemes, including names in non-Latin scripts.
            const segments =
                typeof Intl.Segmenter === "function"
                    ? new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(word)
                    : null;
            const first = segments
                ? segments[Symbol.iterator]().next().value.segment
                : Array.from(word)[0];
            return first.toLocaleUpperCase();
        })
        .join("");
}
