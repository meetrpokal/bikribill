export type ImportReportType = 'sales' | 'returns' | 'settlements';

export interface CanonicalFieldDef {
  key: string;
  label: string;
  required: boolean;
  aliases: string[];
}

export const CANONICAL_FIELDS: Record<ImportReportType, CanonicalFieldDef[]> = {
  sales: [
    { key: 'order_id', label: 'Order ID', required: true, aliases: ['order_id', 'orderid', 'order_no', 'order_number'] },
    { key: 'sub_order_id', label: 'Sub-order ID', required: true, aliases: ['sub_order_id', 'suborder_id', 'sub_order_no', 'order_item_id', 'suborder_no'] },
    { key: 'order_date', label: 'Order Date', required: true, aliases: ['order_date', 'orderdate', 'date_of_order'] },
    { key: 'dispatch_date', label: 'Dispatch Date', required: false, aliases: ['dispatch_date', 'ship_date', 'shipped_date'] },
    { key: 'sku', label: 'SKU', required: true, aliases: ['sku', 'seller_sku', 'product_sku', 'supplier_sku', 'sku_id'] },
    { key: 'product_name', label: 'Product Name', required: false, aliases: ['product_name', 'item_name', 'title', 'description'] },
    { key: 'quantity', label: 'Quantity', required: true, aliases: ['quantity', 'qty', 'item_qty'] },
    { key: 'unit_price', label: 'Unit Price', required: true, aliases: ['unit_price', 'selling_price', 'price', 'rate'] },
    { key: 'discount', label: 'Discount', required: false, aliases: ['discount', 'discount_amount', 'promo_discount'] },
    { key: 'taxable_value', label: 'Taxable Value', required: true, aliases: ['taxable_value', 'taxable_amount', 'taxable'] },
    { key: 'gst_rate_percent', label: 'GST Rate (%)', required: false, aliases: ['gst_rate_percent', 'gst_rate', 'tax_rate', 'gst_percent', 'gst_%'] },
    { key: 'gst_amount', label: 'GST Amount', required: true, aliases: ['gst_amount', 'tax_amount', 'total_gst', 'gst'] },
    { key: 'customer_state', label: 'Customer State', required: false, aliases: ['customer_state', 'state', 'buyer_state', 'ship_to_state', 'place_of_supply'] },
    { key: 'order_status', label: 'Order Status', required: true, aliases: ['order_status', 'status', 'sub_order_status'] },
    { key: 'tracking_id', label: 'Tracking Reference', required: false, aliases: ['tracking_id', 'tracking_no', 'tracking_number', 'awb', 'awb_number'] },
  ],
  returns: [
    { key: 'return_id', label: 'Return ID', required: true, aliases: ['return_id', 'return_no', 'return_number', 'rma_id'] },
    { key: 'order_id', label: 'Original Order ID', required: true, aliases: ['order_id', 'original_order_id', 'order_no', 'order_number'] },
    { key: 'sub_order_id', label: 'Sub-order ID', required: true, aliases: ['sub_order_id', 'suborder_id', 'order_item_id', 'sub_order_no'] },
    { key: 'return_date', label: 'Return Date', required: true, aliases: ['return_date', 'returned_date', 'date_of_return'] },
    { key: 'sku', label: 'SKU', required: true, aliases: ['sku', 'seller_sku', 'product_sku', 'supplier_sku'] },
    { key: 'quantity', label: 'Returned Quantity', required: true, aliases: ['quantity', 'returned_quantity', 'returned_qty', 'qty'] },
    { key: 'refund_amount', label: 'Refund Amount', required: false, aliases: ['refund_amount', 'refund', 'refund_value'] },
    { key: 'return_reason', label: 'Return Reason', required: false, aliases: ['return_reason', 'reason'] },
    { key: 'item_condition', label: 'Item Condition (Good / Damaged)', required: true, aliases: ['item_condition', 'condition', 'return_condition', 'product_condition'] },
    { key: 'return_status', label: 'Return Status', required: false, aliases: ['return_status', 'status'] },
  ],
  settlements: [
    { key: 'settlement_id', label: 'Settlement ID', required: true, aliases: ['settlement_id', 'settlement_ref', 'settlement_no', 'payout_id'] },
    { key: 'order_id', label: 'Order ID', required: false, aliases: ['order_id', 'order_no', 'order_number'] },
    { key: 'sub_order_id', label: 'Sub-order ID', required: false, aliases: ['sub_order_id', 'suborder_id', 'order_item_id', 'sub_order_no'] },
    { key: 'settlement_date', label: 'Settlement Date', required: true, aliases: ['settlement_date', 'payout_date', 'payment_date'] },
    { key: 'gross_amount', label: 'Gross Amount', required: true, aliases: ['gross_amount', 'gross_sales', 'order_amount', 'sale_amount'] },
    { key: 'platform_fee', label: 'Platform Fee', required: false, aliases: ['platform_fee', 'commission', 'marketplace_fee', 'commission_fee'] },
    { key: 'shipping_fee', label: 'Shipping Fee', required: false, aliases: ['shipping_fee', 'shipping_charge', 'freight_fee', 'delivery_fee'] },
    { key: 'other_fee', label: 'Other Fees', required: false, aliases: ['other_fee', 'other_fees', 'misc_fee', 'penalties'] },
    { key: 'tds_amount', label: 'TDS', required: false, aliases: ['tds_amount', 'tds'] },
    { key: 'tcs_amount', label: 'TCS', required: false, aliases: ['tcs_amount', 'tcs'] },
    { key: 'refund_adjustment', label: 'Refund Adjustment', required: false, aliases: ['refund_adjustment', 'refund', 'return_adjustment', 'refund_deduction'] },
    { key: 'net_payout', label: 'Net Payout', required: true, aliases: ['net_payout', 'payout_amount', 'net_settlement', 'settlement_amount', 'final_payout'] },
    { key: 'payout_reference', label: 'Payout Reference (UTR)', required: false, aliases: ['payout_reference', 'utr', 'utr_no', 'utr_number', 'bank_reference', 'neft_utr'] },
  ],
};
