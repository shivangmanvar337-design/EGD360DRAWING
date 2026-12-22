package com.egd.app

data class PromoCodeItem(
    val code: String = "",
    val isUsed: Boolean = false,
    val durationDays: Int = 180,
    val createdAtLabel: String = "",
    val usedByUid: String = ""
)
