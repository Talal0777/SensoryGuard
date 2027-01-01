package com.sensoryguard.protection.childmode

import java.security.MessageDigest
import java.security.NoSuchAlgorithmException
import java.security.SecureRandom
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec

/**
 * A PIN or recovery code as it is kept on the phone: a salted hash that is slow
 * to make on purpose. The code itself is never saved.
 */
class SecretHash
private constructor(
    private val algorithm: String,
    private val iterations: Int,
    private val salt: ByteArray,
    private val hash: ByteArray,
) {
  fun matches(secret: String): Boolean =
      MessageDigest.isEqual(hash, derive(algorithm, iterations, salt, secret))

  /** For saving; [decode] reads it back. */
  fun encode(): String = listOf(algorithm, "$iterations", hex(salt), hex(hash)).joinToString(":")

  companion object {
    private const val SHA256 = "PBKDF2WithHmacSHA256"
    /** Android 7 does not have the one above. */
    private const val SHA1 = "PBKDF2WithHmacSHA1"
    private const val ITERATIONS = 210_000
    private const val SALT_BYTES = 16
    private const val HASH_BITS = 256

    fun of(secret: String, iterations: Int = ITERATIONS): SecretHash {
      val salt = ByteArray(SALT_BYTES).also { SecureRandom().nextBytes(it) }
      val algorithm =
          try {
            SecretKeyFactory.getInstance(SHA256)
            SHA256
          } catch (ignored: NoSuchAlgorithmException) {
            SHA1
          }
      return SecretHash(algorithm, iterations, salt, derive(algorithm, iterations, salt, secret))
    }

    /** Throws [IllegalArgumentException] if the saved text is damaged. */
    fun decode(saved: String): SecretHash {
      val parts = saved.split(':')
      require(parts.size == 4 && parts[0] in setOf(SHA256, SHA1)) { "damaged" }
      val iterations = parts[1].toIntOrNull() ?: 0
      val salt = bytes(parts[2])
      val hash = bytes(parts[3])
      require(iterations > 0 && salt.size == SALT_BYTES && hash.size == HASH_BITS / 8) {
        "damaged"
      }
      return SecretHash(parts[0], iterations, salt, hash)
    }

    private fun derive(
        algorithm: String,
        iterations: Int,
        salt: ByteArray,
        secret: String,
    ): ByteArray {
      val spec = PBEKeySpec(secret.toCharArray(), salt, iterations, HASH_BITS)
      try {
        return SecretKeyFactory.getInstance(algorithm).generateSecret(spec).encoded
      } finally {
        spec.clearPassword()
      }
    }

    private fun hex(bytes: ByteArray) = bytes.joinToString("") { "%02x".format(it) }

    private fun bytes(hex: String): ByteArray {
      require(hex.length % 2 == 0) { "damaged" }
      return hex.chunked(2)
          .map { requireNotNull(it.toIntOrNull(16)) { "damaged" }.toByte() }
          .toByteArray()
    }
  }
}

/** The 6 digits that end child mode. */
object Pin {
  const val LENGTH = 6

  fun isValid(pin: String): Boolean = pin.length == LENGTH && pin.all { it in '0'..'9' }
}

/** Ends child mode if the PIN is forgotten. Shown once, when it is made. */
object RecoveryCode {
  const val LENGTH = 12
  /** As in pairing codes: nothing that looks alike (no 0/O, 1/I/L). */
  const val ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"

  fun create(random: SecureRandom = SecureRandom()): String =
      String(CharArray(LENGTH) { ALPHABET[random.nextInt(ALPHABET.length)] })

  /** The code as it was made, whatever spaces, dashes and case were typed. */
  fun normalize(typed: String): String =
      typed.filterNot { it.isWhitespace() || it == '-' }.uppercase(java.util.Locale.ROOT)

  fun isValid(code: String): Boolean = code.length == LENGTH && code.all { it in ALPHABET }
}
