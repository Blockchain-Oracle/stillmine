/**
 * What a phone calls its addresses and sites towards everybody who carries its messages. Apple and Google read a message
 * on its way, so it says "the one you call 5f3a…", and only this phone knows which one that is.
 */
import { hmac } from '@noble/hashes/hmac.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, randomBytes, utf8ToBytes } from '@noble/hashes/utils.js'

export const newMarks = () => bytesToHex(randomBytes(16))
export const markOf = (marks: string, network: string, id: string) =>
  bytesToHex(hmac(sha256, utf8ToBytes(marks), utf8ToBytes(`${network} ${id}`))).slice(0, 32)
