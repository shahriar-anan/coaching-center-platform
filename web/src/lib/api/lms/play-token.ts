/**
 * The play endpoint sends the video id scrambled, so it is not in plain sight in the network panel or a saved response
 * (plan section 8). This is not encryption: anyone reading this code can undo it. The API uses the same steps.
 *
 * Encode: XOR each character code with the key (cycled), then base64, then reverse the string.
 */
const KEY = "symam-lms";

function xor(text: string): string {
  let out = "";
  for (let i = 0; i < text.length; i++) {
    out += String.fromCharCode(text.charCodeAt(i) ^ KEY.charCodeAt(i % KEY.length));
  }
  return out;
}

export function encodePlayToken(videoId: string): string {
  return btoa(xor(videoId)).split("").reverse().join("");
}

export function decodePlayToken(token: string): string {
  return xor(atob(token.split("").reverse().join("")));
}
