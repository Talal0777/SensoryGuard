package com.sensoryguard.protection.childmode

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

class SecretsTest {
  @Test
  fun `only the same PIN matches, also after saving`() {
    val saved = SecretHash.of("482913").encode()
    val hash = SecretHash.decode(saved)
    assertTrue(hash.matches("482913"))
    assertFalse(hash.matches("482914"))
    assertFalse(hash.matches(""))
    assertFalse("the PIN is not in the saved text", saved.contains("482913"))
  }

  @Test
  fun `the same PIN gives another hash each time`() {
    assertNotEquals(SecretHash.of("000000", 10).encode(), SecretHash.of("000000", 10).encode())
  }

  @Test
  fun `the hash is slow on purpose`() {
    assertTrue(SecretHash.of("123456").encode().split(':')[1].toInt() >= 200_000)
  }

  @Test
  fun `damaged hashes are noticed`() {
    val good = SecretHash.of("123456", 10).encode()
    val parts = good.split(':')
    val damaged =
        listOf(
            "",
            "123456",
            good.dropLast(2),
            good.dropLast(1),
            good.dropLast(1) + "x",
            (listOf("MD5") + parts.drop(1)).joinToString(":"),
            listOf(parts[0], "0", parts[2], parts[3]).joinToString(":"),
            listOf(parts[0], parts[1], "", parts[3]).joinToString(":"),
        )
    damaged.forEach { text ->
      assertThrows(text, IllegalArgumentException::class.java) { SecretHash.decode(text) }
    }
  }

  @Test
  fun `a PIN is exactly six digits`() {
    listOf("000000", "123456").forEach { assertTrue(it, Pin.isValid(it)) }
    listOf("", "12345", "1234567", "12345a", "12 456", "١٢٣٤٥٦").forEach {
      assertFalse(it, Pin.isValid(it))
    }
  }

  @Test
  fun `recovery codes have 12 clear characters and differ`() {
    val codes = List(500) { RecoveryCode.create() }
    assertTrue(codes.all(RecoveryCode::isValid))
    assertEquals(500, codes.toSet().size)
    assertTrue("0O1IL".none { it in RecoveryCode.ALPHABET })
    assertEquals(RecoveryCode.ALPHABET.toSet(), codes.joinToString("").toSet())
  }

  @Test
  fun `spaces, dashes and case do not matter when typing the code`() {
    assertEquals("ABCD2345WXYZ", RecoveryCode.normalize(" abcd 2345-wxyz\n"))
    assertFalse(RecoveryCode.isValid(RecoveryCode.normalize("ABCD 2345 WXY")))
    assertFalse(RecoveryCode.isValid("ABCD2345WXY0"))
  }
}
