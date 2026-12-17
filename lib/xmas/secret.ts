// The secret code: Santa's chimney visit shows it on his sleigh, and the "Enter secret code" button accepts it.
export const SECRET_CODE = "WOBBLYNOEL";
/** The five days before and after Christmas (Dec 20 to Dec 30). */
export const codeSeason = (d: Date = new Date()) => d.getMonth() === 11 && d.getDate() >= 20 && d.getDate() <= 30;
export const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");
