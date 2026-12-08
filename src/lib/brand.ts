/**
 * The brand is "StretchFLEX" (SEO audit, 6 December 2026). Older copy also
 * has "StretchFlex", "Stretchflex" and "Stretch Flex". Addresses, file names
 * and handles (stretchflex.au, StretchFlex-47.jpg, @stretchflexperth) are
 * left alone.
 */
const BRAND = /(?<![\w/@.-])Stretch ?(?:Flex|flex|FLEX)(?![\w/-]|\.\w)/g;

export const brand = (text: string) => text.replace(BRAND, "StretchFLEX");
