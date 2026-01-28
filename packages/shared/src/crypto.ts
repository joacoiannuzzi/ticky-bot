import { createHash } from "node:crypto";
import { xchacha20poly1305 } from "@noble/ciphers/chacha.js";
import {
  bytesToHex,
  hexToBytes,
  managedNonce,
  utf8ToBytes,
} from "@noble/ciphers/utils.js";
import { env } from "@ticky-bot/env/server";

const deriveKey = (): Uint8Array => {
  const hash = createHash("sha256").update(env.BETTER_AUTH_SECRET).digest();
  return new Uint8Array(hash);
};

export const encrypt = (plaintext: string): string => {
  const key = deriveKey();
  const data = utf8ToBytes(plaintext);
  const cipher = managedNonce(xchacha20poly1305)(key);
  return bytesToHex(cipher.encrypt(data));
};

export const decrypt = (ciphertext: string): string => {
  const key = deriveKey();
  const data = hexToBytes(ciphertext);
  const cipher = managedNonce(xchacha20poly1305)(key);
  return new TextDecoder().decode(cipher.decrypt(data));
};
