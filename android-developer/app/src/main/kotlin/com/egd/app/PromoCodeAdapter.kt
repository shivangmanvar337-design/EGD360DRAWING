package com.egd.app

import android.graphics.Color
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.TextView
import androidx.recyclerview.widget.RecyclerView

class PromoCodeAdapter(
    private val items: MutableList<PromoCodeItem> = mutableListOf()
) : RecyclerView.Adapter<PromoCodeAdapter.ViewHolder>() {

    class ViewHolder(view: View) : RecyclerView.ViewHolder(view) {
        val tvCode: TextView = view.findViewById(R.id.tvPromoCode)
        val tvBadge: TextView = view.findViewById(R.id.tvPromoBadge)
        val tvMeta: TextView = view.findViewById(R.id.tvPromoMeta)
    }

    fun submitList(newItems: List<PromoCodeItem>) {
        items.clear()
        items.addAll(newItems)
        notifyDataSetChanged()
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): ViewHolder {
        val v = LayoutInflater.from(parent.context).inflate(R.layout.item_promo_code, parent, false)
        return ViewHolder(v)
    }

    override fun onBindViewHolder(holder: ViewHolder, position: Int) {
        val item = items[position]
        holder.tvCode.text = item.code
        if (item.isUsed) {
            holder.tvBadge.text = "USED"
            holder.tvBadge.setBackgroundColor(Color.parseColor("#FEE2E2"))
            holder.tvBadge.setTextColor(Color.parseColor("#B91C1C"))
        } else {
            holder.tvBadge.text = "UNUSED"
            holder.tvBadge.setBackgroundColor(Color.parseColor("#DCFCE7"))
            holder.tvBadge.setTextColor(Color.parseColor("#15803D"))
        }
        val usedPart = if (item.usedByUid.isNotBlank()) " • Used by: ${item.usedByUid.take(8)}…" else ""
        holder.tvMeta.text = "${item.durationDays} Days • ${item.createdAtLabel}$usedPart"
    }

    override fun getItemCount(): Int = items.size
}
