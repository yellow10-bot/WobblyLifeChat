// The secret code: it is stencilled on the ambulance that comes for Santa after his chimney visit (which only happens at night). Typing it into the "Enter secret code" button
// adds you to the secret chat (the server checks it too, and only the first 10 people get in: see app/api/secret-code and the redeem_secret_code function).
export const SECRET_CODE = "XM7Q4KRZ";
/** The five days before and after Christmas (Dec 20 to Dec 30). */
export const codeSeason = (d: Date = new Date()) => d.getMonth() === 11 && d.getDate() >= 20 && d.getDate() <= 30;
export const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");
