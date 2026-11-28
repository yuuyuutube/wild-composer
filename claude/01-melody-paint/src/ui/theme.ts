/** Track pigments: printmaking inks, distinct in hue and lightness. */
export const PIGMENTS = ['#E5482F', '#2F45C9', '#D99A0E', '#11806A', '#C93F86', '#7A4E2D', '#5A6B7B'];
export const PIGMENT_NAMES = ['朱', '群青', '赭黃', '青綠', '洋紅', '褐', '灰藍'];
export const pigment = (i: number): string => PIGMENTS[((i % PIGMENTS.length) + PIGMENTS.length) % PIGMENTS.length];
