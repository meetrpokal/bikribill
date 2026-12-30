
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "account_transfers": {
                  Row: {
                    "amount_paise": number,"business_id": string,"cancel_reason": string | null,"cancelled_at": string | null,"cancelled_by": string | null,"created_at": string,"created_by": string | null,"from_account_id": string,"id": string,"notes": string | null,"reference_no": string | null,"status": string,"to_account_id": string,"transfer_date": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_paise": number,"business_id": string,"cancel_reason"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"from_account_id": string,"id"?: string,"notes"?: string | null,"reference_no"?: string | null,"status"?: string,"to_account_id": string,"transfer_date": string,"updated_at"?: string
                  }
                  Update: {
                    "amount_paise"?: number,"business_id"?: string,"cancel_reason"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"from_account_id"?: string,"id"?: string,"notes"?: string | null,"reference_no"?: string | null,"status"?: string,"to_account_id"?: string,"transfer_date"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "account_transfers_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "account_transfers_business_id_from_account_id_fkey"
      columns: ["business_id","from_account_id"]
isOneToOne: false
      referencedRelation: "account_balances"
      referencedColumns: ["business_id","account_id"]
    },{
      foreignKeyName: "account_transfers_business_id_from_account_id_fkey"
      columns: ["business_id","from_account_id"]
isOneToOne: false
      referencedRelation: "bank_accounts"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "account_transfers_business_id_to_account_id_fkey"
      columns: ["business_id","to_account_id"]
isOneToOne: false
      referencedRelation: "account_balances"
      referencedColumns: ["business_id","account_id"]
    },{
      foreignKeyName: "account_transfers_business_id_to_account_id_fkey"
      columns: ["business_id","to_account_id"]
isOneToOne: false
      referencedRelation: "bank_accounts"
      referencedColumns: ["business_id","id"]
    }
                  ]
                },"audit_logs": {
                  Row: {
                    "action": string,"actor_id": string | null,"business_id": string,"created_at": string,"id": string,"new_data": Json | null,"old_data": Json | null,"record_id": string | null,"table_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"business_id": string,"created_at"?: string,"id"?: string,"new_data"?: Json | null,"old_data"?: Json | null,"record_id"?: string | null,"table_name": string
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"business_id"?: string,"created_at"?: string,"id"?: string,"new_data"?: Json | null,"old_data"?: Json | null,"record_id"?: string | null,"table_name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"bank_accounts": {
                  Row: {
                    "account_name": string,"account_number": string | null,"account_type": string,"bank_name": string | null,"branch": string | null,"business_id": string,"created_at": string,"created_by": string | null,"id": string,"ifsc_code": string | null,"is_active": boolean,"is_default": boolean,"opening_balance_paise": number,"updated_at": string,"upi_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "account_name": string,"account_number"?: string | null,"account_type"?: string,"bank_name"?: string | null,"branch"?: string | null,"business_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"ifsc_code"?: string | null,"is_active"?: boolean,"is_default"?: boolean,"opening_balance_paise"?: number,"updated_at"?: string,"upi_id"?: string | null
                  }
                  Update: {
                    "account_name"?: string,"account_number"?: string | null,"account_type"?: string,"bank_name"?: string | null,"branch"?: string | null,"business_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"ifsc_code"?: string | null,"is_active"?: boolean,"is_default"?: boolean,"opening_balance_paise"?: number,"updated_at"?: string,"upi_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "bank_accounts_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    }
                  ]
                },"business_members": {
                  Row: {
                    "business_id": string,"created_at": string,"id": string,"invited_by": string | null,"role": string,"status": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"created_at"?: string,"id"?: string,"invited_by"?: string | null,"role": string,"status"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "business_id"?: string,"created_at"?: string,"id"?: string,"invited_by"?: string | null,"role"?: string,"status"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "business_members_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    }
                  ]
                },"businesses": {
                  Row: {
                    "created_at": string,"created_by": string | null,"currency": string,"default_state_code": string | null,"email": string | null,"enrolment_no": string | null,"financial_year_start_month": number,"id": string,"idempotency_key": string | null,"is_active": boolean,"legal_name": string | null,"name": string,"phone": string | null,"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"currency"?: string,"default_state_code"?: string | null,"email"?: string | null,"enrolment_no"?: string | null,"financial_year_start_month"?: number,"id"?: string,"idempotency_key"?: string | null,"is_active"?: boolean,"legal_name"?: string | null,"name": string,"phone"?: string | null,"timezone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"currency"?: string,"default_state_code"?: string | null,"email"?: string | null,"enrolment_no"?: string | null,"financial_year_start_month"?: number,"id"?: string,"idempotency_key"?: string | null,"is_active"?: boolean,"legal_name"?: string | null,"name"?: string,"phone"?: string | null,"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "businesses_default_state_code_fkey"
      columns: ["default_state_code"]
isOneToOne: false
      referencedRelation: "states"
      referencedColumns: ["code"]
    }
                  ]
                },"credit_note_items": {
                  Row: {
                    "business_id": string,"cess_paise": number,"cgst_paise": number,"created_at": string,"credit_note_id": string,"hsn_code": string | null,"id": string,"igst_paise": number,"invoice_item_id": string | null,"line_total_paise": number,"order_item_id": string | null,"product_name": string,"quantity": number,"sgst_paise": number,"tax_rate_bps": number,"tax_rate_id": string | null,"taxable_paise": number,"unit": string,"unit_price_paise": number,"updated_at": string,"variant_id": string | null,"variant_label": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"cess_paise"?: number,"cgst_paise"?: number,"created_at"?: string,"credit_note_id": string,"hsn_code"?: string | null,"id"?: string,"igst_paise"?: number,"invoice_item_id"?: string | null,"line_total_paise": number,"order_item_id"?: string | null,"product_name": string,"quantity": number,"sgst_paise"?: number,"tax_rate_bps": number,"tax_rate_id"?: string | null,"taxable_paise": number,"unit"?: string,"unit_price_paise": number,"updated_at"?: string,"variant_id"?: string | null,"variant_label"?: string | null
                  }
                  Update: {
                    "business_id"?: string,"cess_paise"?: number,"cgst_paise"?: number,"created_at"?: string,"credit_note_id"?: string,"hsn_code"?: string | null,"id"?: string,"igst_paise"?: number,"invoice_item_id"?: string | null,"line_total_paise"?: number,"order_item_id"?: string | null,"product_name"?: string,"quantity"?: number,"sgst_paise"?: number,"tax_rate_bps"?: number,"tax_rate_id"?: string | null,"taxable_paise"?: number,"unit"?: string,"unit_price_paise"?: number,"updated_at"?: string,"variant_id"?: string | null,"variant_label"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "credit_note_items_business_id_credit_note_id_fkey"
      columns: ["business_id","credit_note_id"]
isOneToOne: false
      referencedRelation: "credit_note_refund_balances"
      referencedColumns: ["business_id","credit_note_id"]
    },{
      foreignKeyName: "credit_note_items_business_id_credit_note_id_fkey"
      columns: ["business_id","credit_note_id"]
isOneToOne: false
      referencedRelation: "credit_notes"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "credit_note_items_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "credit_note_items_business_id_invoice_item_id_fkey"
      columns: ["business_id","invoice_item_id"]
isOneToOne: false
      referencedRelation: "invoice_items"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "credit_note_items_business_id_order_item_id_fkey"
      columns: ["business_id","order_item_id"]
isOneToOne: false
      referencedRelation: "order_items"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "credit_note_items_business_id_variant_id_fkey"
      columns: ["business_id","variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "credit_note_items_tax_rate_id_fkey"
      columns: ["tax_rate_id"]
isOneToOne: false
      referencedRelation: "tax_rates"
      referencedColumns: ["id"]
    }
                  ]
                },"credit_note_series": {
                  Row: {
                    "business_id": string,"created_at": string,"created_by": string | null,"financial_year": string,"gst_registration_id": string,"id": string,"is_active": boolean,"next_number": number,"padding": number,"prefix": string,"separator": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"created_at"?: string,"created_by"?: string | null,"financial_year": string,"gst_registration_id": string,"id"?: string,"is_active"?: boolean,"next_number"?: number,"padding"?: number,"prefix"?: string,"separator"?: string,"updated_at"?: string
                  }
                  Update: {
                    "business_id"?: string,"created_at"?: string,"created_by"?: string | null,"financial_year"?: string,"gst_registration_id"?: string,"id"?: string,"is_active"?: boolean,"next_number"?: number,"padding"?: number,"prefix"?: string,"separator"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "credit_note_series_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "credit_note_series_business_id_gst_registration_id_fkey"
      columns: ["business_id","gst_registration_id"]
isOneToOne: false
      referencedRelation: "gst_registrations"
      referencedColumns: ["business_id","id"]
    }
                  ]
                },"credit_notes": {
                  Row: {
                    "business_id": string,"buyer_snapshot": NonNullable<Json>,"calculated_tax_paise": number | null,"cess_paise": number,"cgst_paise": number,"created_at": string,"created_by": string | null,"credit_note_date": string,"credit_note_number": string,"customer_id": string | null,"finalise_key": string | null,"financial_year": string,"gst_registration_id": string | null,"has_tax_mismatch": boolean,"id": string,"igst_paise": number,"invoice_id": string | null,"mismatch_note": string | null,"order_id": string | null,"place_of_supply_state_code": string,"prior_fy_warning": boolean,"reason": string | null,"return_id": string | null,"round_off_paise": number,"seller_snapshot": NonNullable<Json>,"selling_account_id": string | null,"settlement_mode": string,"sgst_paise": number,"source": string,"status": string,"taxable_paise": number,"total_paise": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"buyer_snapshot"?: NonNullable<Json>,"calculated_tax_paise"?: number | null,"cess_paise"?: number,"cgst_paise"?: number,"created_at"?: string,"created_by"?: string | null,"credit_note_date": string,"credit_note_number": string,"customer_id"?: string | null,"finalise_key"?: string | null,"financial_year": string,"gst_registration_id"?: string | null,"has_tax_mismatch"?: boolean,"id"?: string,"igst_paise"?: number,"invoice_id"?: string | null,"mismatch_note"?: string | null,"order_id"?: string | null,"place_of_supply_state_code": string,"prior_fy_warning"?: boolean,"reason"?: string | null,"return_id"?: string | null,"round_off_paise"?: number,"seller_snapshot"?: NonNullable<Json>,"selling_account_id"?: string | null,"settlement_mode"?: string,"sgst_paise"?: number,"source": string,"status"?: string,"taxable_paise"?: number,"total_paise"?: number,"updated_at"?: string
                  }
                  Update: {
                    "business_id"?: string,"buyer_snapshot"?: NonNullable<Json>,"calculated_tax_paise"?: number | null,"cess_paise"?: number,"cgst_paise"?: number,"created_at"?: string,"created_by"?: string | null,"credit_note_date"?: string,"credit_note_number"?: string,"customer_id"?: string | null,"finalise_key"?: string | null,"financial_year"?: string,"gst_registration_id"?: string | null,"has_tax_mismatch"?: boolean,"id"?: string,"igst_paise"?: number,"invoice_id"?: string | null,"mismatch_note"?: string | null,"order_id"?: string | null,"place_of_supply_state_code"?: string,"prior_fy_warning"?: boolean,"reason"?: string | null,"return_id"?: string | null,"round_off_paise"?: number,"seller_snapshot"?: NonNullable<Json>,"selling_account_id"?: string | null,"settlement_mode"?: string,"sgst_paise"?: number,"source"?: string,"status"?: string,"taxable_paise"?: number,"total_paise"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "credit_notes_business_id_customer_id_fkey"
      columns: ["business_id","customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "credit_notes_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "credit_notes_business_id_gst_registration_id_fkey"
      columns: ["business_id","gst_registration_id"]
isOneToOne: false
      referencedRelation: "gst_registrations"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "credit_notes_business_id_invoice_id_fkey"
      columns: ["business_id","invoice_id"]
isOneToOne: false
      referencedRelation: "invoice_balances"
      referencedColumns: ["business_id","invoice_id"]
    },{
      foreignKeyName: "credit_notes_business_id_invoice_id_fkey"
      columns: ["business_id","invoice_id"]
isOneToOne: false
      referencedRelation: "invoices"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "credit_notes_business_id_order_id_fkey"
      columns: ["business_id","order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "credit_notes_business_id_selling_account_id_fkey"
      columns: ["business_id","selling_account_id"]
isOneToOne: false
      referencedRelation: "selling_accounts"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "credit_notes_business_return_fk"
      columns: ["business_id","return_id"]
isOneToOne: false
      referencedRelation: "returns"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "credit_notes_place_of_supply_state_code_fkey"
      columns: ["place_of_supply_state_code"]
isOneToOne: false
      referencedRelation: "states"
      referencedColumns: ["code"]
    }
                  ]
                },"customers": {
                  Row: {
                    "address_line1": string | null,"address_line2": string | null,"business_id": string,"city": string | null,"created_at": string,"created_by": string | null,"customer_type": string,"email": string | null,"gstin": string | null,"id": string,"is_active": boolean,"name": string | null,"phone": string | null,"pincode": string | null,"state_code": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address_line1"?: string | null,"address_line2"?: string | null,"business_id": string,"city"?: string | null,"created_at"?: string,"created_by"?: string | null,"customer_type"?: string,"email"?: string | null,"gstin"?: string | null,"id"?: string,"is_active"?: boolean,"name"?: string | null,"phone"?: string | null,"pincode"?: string | null,"state_code"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "address_line1"?: string | null,"address_line2"?: string | null,"business_id"?: string,"city"?: string | null,"created_at"?: string,"created_by"?: string | null,"customer_type"?: string,"email"?: string | null,"gstin"?: string | null,"id"?: string,"is_active"?: boolean,"name"?: string | null,"phone"?: string | null,"pincode"?: string | null,"state_code"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "customers_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "customers_state_code_fkey"
      columns: ["state_code"]
isOneToOne: false
      referencedRelation: "states"
      referencedColumns: ["code"]
    }
                  ]
                },"data_requests": {
                  Row: {
                    "business_id": string,"confirmed_retention_notice": boolean,"created_at": string,"id": string,"reason": string | null,"request_type": string,"requested_by": string,"reviewed_at": string | null,"reviewed_by": string | null,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"confirmed_retention_notice"?: boolean,"created_at"?: string,"id"?: string,"reason"?: string | null,"request_type": string,"requested_by": string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "business_id"?: string,"confirmed_retention_notice"?: boolean,"created_at"?: string,"id"?: string,"reason"?: string | null,"request_type"?: string,"requested_by"?: string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "data_requests_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    }
                  ]
                },"expense_categories": {
                  Row: {
                    "business_id": string,"created_at": string,"created_by": string | null,"description": string | null,"id": string,"is_active": boolean,"name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"is_active"?: boolean,"name": string,"updated_at"?: string
                  }
                  Update: {
                    "business_id"?: string,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"is_active"?: boolean,"name"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "expense_categories_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    }
                  ]
                },"expenses": {
                  Row: {
                    "bank_account_id": string | null,"bill_number": string | null,"business_id": string,"cancel_reason": string | null,"cancelled_at": string | null,"cancelled_by": string | null,"category_id": string,"cgst_paise": number,"created_at": string,"created_by": string | null,"description": string,"expense_date": string,"gst_registration_id": string | null,"id": string,"igst_paise": number,"notes": string | null,"payment_method": string | null,"sgst_paise": number,"status": string,"supplier_id": string | null,"taxable_paise": number,"total_paise": number,"updated_at": string,"vendor_name": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "bank_account_id"?: string | null,"bill_number"?: string | null,"business_id": string,"cancel_reason"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"category_id": string,"cgst_paise"?: number,"created_at"?: string,"created_by"?: string | null,"description": string,"expense_date": string,"gst_registration_id"?: string | null,"id"?: string,"igst_paise"?: number,"notes"?: string | null,"payment_method"?: string | null,"sgst_paise"?: number,"status"?: string,"supplier_id"?: string | null,"taxable_paise"?: number,"total_paise"?: number,"updated_at"?: string,"vendor_name"?: string | null
                  }
                  Update: {
                    "bank_account_id"?: string | null,"bill_number"?: string | null,"business_id"?: string,"cancel_reason"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"category_id"?: string,"cgst_paise"?: number,"created_at"?: string,"created_by"?: string | null,"description"?: string,"expense_date"?: string,"gst_registration_id"?: string | null,"id"?: string,"igst_paise"?: number,"notes"?: string | null,"payment_method"?: string | null,"sgst_paise"?: number,"status"?: string,"supplier_id"?: string | null,"taxable_paise"?: number,"total_paise"?: number,"updated_at"?: string,"vendor_name"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "expenses_business_id_bank_account_id_fkey"
      columns: ["business_id","bank_account_id"]
isOneToOne: false
      referencedRelation: "account_balances"
      referencedColumns: ["business_id","account_id"]
    },{
      foreignKeyName: "expenses_business_id_bank_account_id_fkey"
      columns: ["business_id","bank_account_id"]
isOneToOne: false
      referencedRelation: "bank_accounts"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "expenses_business_id_category_id_fkey"
      columns: ["business_id","category_id"]
isOneToOne: false
      referencedRelation: "expense_categories"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "expenses_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_business_id_gst_registration_id_fkey"
      columns: ["business_id","gst_registration_id"]
isOneToOne: false
      referencedRelation: "gst_registrations"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "expenses_business_id_supplier_id_fkey"
      columns: ["business_id","supplier_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["business_id","id"]
    }
                  ]
                },"gst_registrations": {
                  Row: {
                    "address_line1": string,"address_line2": string,"business_id": string,"city": string,"created_at": string,"created_by": string | null,"enrolment_no": string | null,"gstin": string | null,"id": string,"is_active": boolean,"is_default": boolean,"legal_name": string,"pincode": string | null,"state_code": string,"trade_name": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address_line1"?: string,"address_line2"?: string,"business_id": string,"city"?: string,"created_at"?: string,"created_by"?: string | null,"enrolment_no"?: string | null,"gstin"?: string | null,"id"?: string,"is_active"?: boolean,"is_default"?: boolean,"legal_name": string,"pincode"?: string | null,"state_code": string,"trade_name"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "address_line1"?: string,"address_line2"?: string,"business_id"?: string,"city"?: string,"created_at"?: string,"created_by"?: string | null,"enrolment_no"?: string | null,"gstin"?: string | null,"id"?: string,"is_active"?: boolean,"is_default"?: boolean,"legal_name"?: string,"pincode"?: string | null,"state_code"?: string,"trade_name"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "gst_registrations_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "gst_registrations_state_code_fkey"
      columns: ["state_code"]
isOneToOne: false
      referencedRelation: "states"
      referencedColumns: ["code"]
    }
                  ]
                },"import_batches": {
                  Row: {
                    "business_id": string,"column_map_used": NonNullable<Json>,"created_at": string,"duplicate_rows": number,"error_rows": number,"file_hash": string,"file_name": string,"id": string,"idempotency_key": string | null,"inserted_rows": number,"manual_review_rows": number,"period_end": string | null,"period_start": string | null,"platform_code": string,"report_type": string,"reversal_reason": string | null,"reversed_at": string | null,"reversed_by": string | null,"selling_account_id": string | null,"skipped_rows": number,"status": string,"storage_path": string | null,"summary": NonNullable<Json>,"total_rows": number,"updated_at": string,"uploaded_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"column_map_used"?: NonNullable<Json>,"created_at"?: string,"duplicate_rows"?: number,"error_rows"?: number,"file_hash": string,"file_name": string,"id"?: string,"idempotency_key"?: string | null,"inserted_rows"?: number,"manual_review_rows"?: number,"period_end"?: string | null,"period_start"?: string | null,"platform_code": string,"report_type": string,"reversal_reason"?: string | null,"reversed_at"?: string | null,"reversed_by"?: string | null,"selling_account_id"?: string | null,"skipped_rows"?: number,"status"?: string,"storage_path"?: string | null,"summary"?: NonNullable<Json>,"total_rows"?: number,"updated_at"?: string,"uploaded_by"?: string | null
                  }
                  Update: {
                    "business_id"?: string,"column_map_used"?: NonNullable<Json>,"created_at"?: string,"duplicate_rows"?: number,"error_rows"?: number,"file_hash"?: string,"file_name"?: string,"id"?: string,"idempotency_key"?: string | null,"inserted_rows"?: number,"manual_review_rows"?: number,"period_end"?: string | null,"period_start"?: string | null,"platform_code"?: string,"report_type"?: string,"reversal_reason"?: string | null,"reversed_at"?: string | null,"reversed_by"?: string | null,"selling_account_id"?: string | null,"skipped_rows"?: number,"status"?: string,"storage_path"?: string | null,"summary"?: NonNullable<Json>,"total_rows"?: number,"updated_at"?: string,"uploaded_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "import_batches_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "import_batches_business_id_selling_account_id_fkey"
      columns: ["business_id","selling_account_id"]
isOneToOne: false
      referencedRelation: "selling_accounts"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "import_batches_platform_code_fkey"
      columns: ["platform_code"]
isOneToOne: false
      referencedRelation: "platforms"
      referencedColumns: ["code"]
    }
                  ]
                },"import_column_mappings": {
                  Row: {
                    "business_id": string,"column_map": NonNullable<Json>,"created_at": string,"created_by": string | null,"id": string,"mapping_name": string,"platform_code": string,"report_type": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"column_map"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"id"?: string,"mapping_name"?: string,"platform_code": string,"report_type": string,"updated_at"?: string
                  }
                  Update: {
                    "business_id"?: string,"column_map"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"id"?: string,"mapping_name"?: string,"platform_code"?: string,"report_type"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "import_column_mappings_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "import_column_mappings_platform_code_fkey"
      columns: ["platform_code"]
isOneToOne: false
      referencedRelation: "platforms"
      referencedColumns: ["code"]
    }
                  ]
                },"import_rows": {
                  Row: {
                    "business_id": string,"created_at": string,"document_number": string | null,"error_message": string | null,"id": string,"import_batch_id": string,"linked_entity_id": string | null,"linked_entity_type": string | null,"platform_order_item_id": string | null,"raw_data": NonNullable<Json>,"row_number": number,"selling_account_id": string | null,"status": string,"suggested_fix": string | null,"transaction_type": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"created_at"?: string,"document_number"?: string | null,"error_message"?: string | null,"id"?: string,"import_batch_id": string,"linked_entity_id"?: string | null,"linked_entity_type"?: string | null,"platform_order_item_id"?: string | null,"raw_data": NonNullable<Json>,"row_number": number,"selling_account_id"?: string | null,"status"?: string,"suggested_fix"?: string | null,"transaction_type": string,"updated_at"?: string
                  }
                  Update: {
                    "business_id"?: string,"created_at"?: string,"document_number"?: string | null,"error_message"?: string | null,"id"?: string,"import_batch_id"?: string,"linked_entity_id"?: string | null,"linked_entity_type"?: string | null,"platform_order_item_id"?: string | null,"raw_data"?: NonNullable<Json>,"row_number"?: number,"selling_account_id"?: string | null,"status"?: string,"suggested_fix"?: string | null,"transaction_type"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "import_rows_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "import_rows_business_id_import_batch_id_fkey"
      columns: ["business_id","import_batch_id"]
isOneToOne: false
      referencedRelation: "import_batches"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "import_rows_business_id_selling_account_id_fkey"
      columns: ["business_id","selling_account_id"]
isOneToOne: false
      referencedRelation: "selling_accounts"
      referencedColumns: ["business_id","id"]
    }
                  ]
                },"invoice_items": {
                  Row: {
                    "business_id": string,"cess_paise": number,"cgst_paise": number,"created_at": string,"discount_bps": number,"discount_paise": number,"hsn_code": string | null,"id": string,"igst_paise": number,"invoice_id": string,"line_total_paise": number,"order_item_id": string | null,"price_includes_gst": boolean,"product_name": string,"quantity": number,"sgst_paise": number,"tax_rate_bps": number,"tax_rate_id": string | null,"taxable_paise": number,"unit": string,"unit_price_paise": number,"updated_at": string,"variant_id": string | null,"variant_label": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"cess_paise"?: number,"cgst_paise"?: number,"created_at"?: string,"discount_bps"?: number,"discount_paise"?: number,"hsn_code"?: string | null,"id"?: string,"igst_paise"?: number,"invoice_id": string,"line_total_paise": number,"order_item_id"?: string | null,"price_includes_gst"?: boolean,"product_name": string,"quantity": number,"sgst_paise"?: number,"tax_rate_bps": number,"tax_rate_id"?: string | null,"taxable_paise": number,"unit"?: string,"unit_price_paise": number,"updated_at"?: string,"variant_id"?: string | null,"variant_label"?: string | null
                  }
                  Update: {
                    "business_id"?: string,"cess_paise"?: number,"cgst_paise"?: number,"created_at"?: string,"discount_bps"?: number,"discount_paise"?: number,"hsn_code"?: string | null,"id"?: string,"igst_paise"?: number,"invoice_id"?: string,"line_total_paise"?: number,"order_item_id"?: string | null,"price_includes_gst"?: boolean,"product_name"?: string,"quantity"?: number,"sgst_paise"?: number,"tax_rate_bps"?: number,"tax_rate_id"?: string | null,"taxable_paise"?: number,"unit"?: string,"unit_price_paise"?: number,"updated_at"?: string,"variant_id"?: string | null,"variant_label"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "invoice_items_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoice_items_business_id_invoice_id_fkey"
      columns: ["business_id","invoice_id"]
isOneToOne: false
      referencedRelation: "invoice_balances"
      referencedColumns: ["business_id","invoice_id"]
    },{
      foreignKeyName: "invoice_items_business_id_invoice_id_fkey"
      columns: ["business_id","invoice_id"]
isOneToOne: false
      referencedRelation: "invoices"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "invoice_items_business_id_order_item_id_fkey"
      columns: ["business_id","order_item_id"]
isOneToOne: false
      referencedRelation: "order_items"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "invoice_items_business_id_variant_id_fkey"
      columns: ["business_id","variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "invoice_items_tax_rate_id_fkey"
      columns: ["tax_rate_id"]
isOneToOne: false
      referencedRelation: "tax_rates"
      referencedColumns: ["id"]
    }
                  ]
                },"invoice_series": {
                  Row: {
                    "business_id": string,"created_at": string,"created_by": string | null,"financial_year": string,"gst_registration_id": string,"id": string,"is_active": boolean,"next_number": number,"padding": number,"prefix": string,"separator": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"created_at"?: string,"created_by"?: string | null,"financial_year": string,"gst_registration_id": string,"id"?: string,"is_active"?: boolean,"next_number"?: number,"padding"?: number,"prefix"?: string,"separator"?: string,"updated_at"?: string
                  }
                  Update: {
                    "business_id"?: string,"created_at"?: string,"created_by"?: string | null,"financial_year"?: string,"gst_registration_id"?: string,"id"?: string,"is_active"?: boolean,"next_number"?: number,"padding"?: number,"prefix"?: string,"separator"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "invoice_series_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoice_series_business_id_gst_registration_id_fkey"
      columns: ["business_id","gst_registration_id"]
isOneToOne: false
      referencedRelation: "gst_registrations"
      referencedColumns: ["business_id","id"]
    }
                  ]
                },"invoices": {
                  Row: {
                    "bank_snapshot": NonNullable<Json>,"business_id": string,"buyer_snapshot": NonNullable<Json>,"calculated_tax_paise": number | null,"cancel_reason": string | null,"cancelled_at": string | null,"cancelled_by": string | null,"cess_paise": number,"cgst_paise": number,"created_at": string,"created_by": string | null,"customer_id": string | null,"discount_paise": number,"document_title": string,"due_date": string | null,"finalise_key": string | null,"financial_year": string,"gst_registration_id": string | null,"has_tax_mismatch": boolean,"id": string,"igst_paise": number,"invoice_date": string,"invoice_number": string,"invoice_series_id": string | null,"is_reverse_charge": boolean,"mismatch_note": string | null,"notes": string | null,"order_id": string | null,"place_of_supply_state_code": string,"platform_code": string,"round_off_paise": number,"seller_snapshot": NonNullable<Json>,"selling_account_id": string | null,"sgst_paise": number,"source": string,"status": string,"stock_location_id": string | null,"taxable_paise": number,"total_paise": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bank_snapshot"?: NonNullable<Json>,"business_id": string,"buyer_snapshot"?: NonNullable<Json>,"calculated_tax_paise"?: number | null,"cancel_reason"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"cess_paise"?: number,"cgst_paise"?: number,"created_at"?: string,"created_by"?: string | null,"customer_id"?: string | null,"discount_paise"?: number,"document_title"?: string,"due_date"?: string | null,"finalise_key"?: string | null,"financial_year": string,"gst_registration_id"?: string | null,"has_tax_mismatch"?: boolean,"id"?: string,"igst_paise"?: number,"invoice_date": string,"invoice_number": string,"invoice_series_id"?: string | null,"is_reverse_charge"?: boolean,"mismatch_note"?: string | null,"notes"?: string | null,"order_id"?: string | null,"place_of_supply_state_code": string,"platform_code"?: string,"round_off_paise"?: number,"seller_snapshot"?: NonNullable<Json>,"selling_account_id"?: string | null,"sgst_paise"?: number,"source": string,"status"?: string,"stock_location_id"?: string | null,"taxable_paise"?: number,"total_paise"?: number,"updated_at"?: string
                  }
                  Update: {
                    "bank_snapshot"?: NonNullable<Json>,"business_id"?: string,"buyer_snapshot"?: NonNullable<Json>,"calculated_tax_paise"?: number | null,"cancel_reason"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"cess_paise"?: number,"cgst_paise"?: number,"created_at"?: string,"created_by"?: string | null,"customer_id"?: string | null,"discount_paise"?: number,"document_title"?: string,"due_date"?: string | null,"finalise_key"?: string | null,"financial_year"?: string,"gst_registration_id"?: string | null,"has_tax_mismatch"?: boolean,"id"?: string,"igst_paise"?: number,"invoice_date"?: string,"invoice_number"?: string,"invoice_series_id"?: string | null,"is_reverse_charge"?: boolean,"mismatch_note"?: string | null,"notes"?: string | null,"order_id"?: string | null,"place_of_supply_state_code"?: string,"platform_code"?: string,"round_off_paise"?: number,"seller_snapshot"?: NonNullable<Json>,"selling_account_id"?: string | null,"sgst_paise"?: number,"source"?: string,"status"?: string,"stock_location_id"?: string | null,"taxable_paise"?: number,"total_paise"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "invoices_business_id_customer_id_fkey"
      columns: ["business_id","customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "invoices_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_business_id_gst_registration_id_fkey"
      columns: ["business_id","gst_registration_id"]
isOneToOne: false
      referencedRelation: "gst_registrations"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "invoices_business_id_invoice_series_id_fkey"
      columns: ["business_id","invoice_series_id"]
isOneToOne: false
      referencedRelation: "invoice_series"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "invoices_business_id_order_id_fkey"
      columns: ["business_id","order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "invoices_business_id_selling_account_id_fkey"
      columns: ["business_id","selling_account_id"]
isOneToOne: false
      referencedRelation: "selling_accounts"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "invoices_business_stock_location_fk"
      columns: ["business_id","stock_location_id"]
isOneToOne: false
      referencedRelation: "stock_locations"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "invoices_place_of_supply_state_code_fkey"
      columns: ["place_of_supply_state_code"]
isOneToOne: false
      referencedRelation: "states"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "invoices_platform_code_fkey"
      columns: ["platform_code"]
isOneToOne: false
      referencedRelation: "platforms"
      referencedColumns: ["code"]
    }
                  ]
                },"order_items": {
                  Row: {
                    "business_id": string,"created_at": string,"discount_paise": number,"id": string,"item_name": string,"order_id": string,"platform_order_item_id": string | null,"platform_sku": string | null,"quantity": number,"status": string,"tax_paise": number,"total_paise": number,"unit_price_paise": number,"updated_at": string,"variant_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"created_at"?: string,"discount_paise"?: number,"id"?: string,"item_name": string,"order_id": string,"platform_order_item_id"?: string | null,"platform_sku"?: string | null,"quantity": number,"status"?: string,"tax_paise"?: number,"total_paise"?: number,"unit_price_paise"?: number,"updated_at"?: string,"variant_id"?: string | null
                  }
                  Update: {
                    "business_id"?: string,"created_at"?: string,"discount_paise"?: number,"id"?: string,"item_name"?: string,"order_id"?: string,"platform_order_item_id"?: string | null,"platform_sku"?: string | null,"quantity"?: number,"status"?: string,"tax_paise"?: number,"total_paise"?: number,"unit_price_paise"?: number,"updated_at"?: string,"variant_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_items_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_business_id_order_id_fkey"
      columns: ["business_id","order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "order_items_business_id_variant_id_fkey"
      columns: ["business_id","variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["business_id","id"]
    }
                  ]
                },"orders": {
                  Row: {
                    "business_id": string,"courier_name": string | null,"created_at": string,"created_by": string | null,"customer_id": string | null,"id": string,"notes": string | null,"order_date": string,"payment_mode": string,"platform_code": string,"platform_order_id": string,"selling_account_id": string | null,"ship_to_pincode": string | null,"ship_to_state_code": string | null,"status": string,"total_paise": number,"tracking_number": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"courier_name"?: string | null,"created_at"?: string,"created_by"?: string | null,"customer_id"?: string | null,"id"?: string,"notes"?: string | null,"order_date": string,"payment_mode"?: string,"platform_code": string,"platform_order_id": string,"selling_account_id"?: string | null,"ship_to_pincode"?: string | null,"ship_to_state_code"?: string | null,"status"?: string,"total_paise"?: number,"tracking_number"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "business_id"?: string,"courier_name"?: string | null,"created_at"?: string,"created_by"?: string | null,"customer_id"?: string | null,"id"?: string,"notes"?: string | null,"order_date"?: string,"payment_mode"?: string,"platform_code"?: string,"platform_order_id"?: string,"selling_account_id"?: string | null,"ship_to_pincode"?: string | null,"ship_to_state_code"?: string | null,"status"?: string,"total_paise"?: number,"tracking_number"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "orders_business_id_customer_id_fkey"
      columns: ["business_id","customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "orders_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_business_id_selling_account_id_fkey"
      columns: ["business_id","selling_account_id"]
isOneToOne: false
      referencedRelation: "selling_accounts"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "orders_platform_code_fkey"
      columns: ["platform_code"]
isOneToOne: false
      referencedRelation: "platforms"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "orders_ship_to_state_code_fkey"
      columns: ["ship_to_state_code"]
isOneToOne: false
      referencedRelation: "states"
      referencedColumns: ["code"]
    }
                  ]
                },"payment_allocations": {
                  Row: {
                    "amount_paise": number,"business_id": string,"created_at": string,"created_by": string | null,"expense_id": string | null,"id": string,"invoice_id": string | null,"payment_id": string,"purchase_id": string | null,"settlement_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_paise": number,"business_id": string,"created_at"?: string,"created_by"?: string | null,"expense_id"?: string | null,"id"?: string,"invoice_id"?: string | null,"payment_id": string,"purchase_id"?: string | null,"settlement_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "amount_paise"?: number,"business_id"?: string,"created_at"?: string,"created_by"?: string | null,"expense_id"?: string | null,"id"?: string,"invoice_id"?: string | null,"payment_id"?: string,"purchase_id"?: string | null,"settlement_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payment_allocations_business_id_expense_id_fkey"
      columns: ["business_id","expense_id"]
isOneToOne: false
      referencedRelation: "expenses"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "payment_allocations_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payment_allocations_business_id_invoice_id_fkey"
      columns: ["business_id","invoice_id"]
isOneToOne: false
      referencedRelation: "invoice_balances"
      referencedColumns: ["business_id","invoice_id"]
    },{
      foreignKeyName: "payment_allocations_business_id_invoice_id_fkey"
      columns: ["business_id","invoice_id"]
isOneToOne: false
      referencedRelation: "invoices"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "payment_allocations_business_id_payment_id_fkey"
      columns: ["business_id","payment_id"]
isOneToOne: false
      referencedRelation: "payments"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "payment_allocations_business_id_purchase_id_fkey"
      columns: ["business_id","purchase_id"]
isOneToOne: false
      referencedRelation: "purchase_balances"
      referencedColumns: ["business_id","purchase_id"]
    },{
      foreignKeyName: "payment_allocations_business_id_purchase_id_fkey"
      columns: ["business_id","purchase_id"]
isOneToOne: false
      referencedRelation: "purchases"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "payment_allocations_business_id_settlement_id_fkey"
      columns: ["business_id","settlement_id"]
isOneToOne: false
      referencedRelation: "settlements"
      referencedColumns: ["business_id","id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount_paise": number,"bank_account_id": string | null,"business_id": string,"cancel_reason": string | null,"cancelled_at": string | null,"cancelled_by": string | null,"created_at": string,"created_by": string | null,"credit_note_id": string | null,"customer_id": string | null,"direction": string,"id": string,"idempotency_key": string | null,"notes": string | null,"party_type": string,"payment_date": string,"payment_mode": string,"reference_no": string | null,"settlement_id": string | null,"status": string,"supplier_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_paise": number,"bank_account_id"?: string | null,"business_id": string,"cancel_reason"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"credit_note_id"?: string | null,"customer_id"?: string | null,"direction": string,"id"?: string,"idempotency_key"?: string | null,"notes"?: string | null,"party_type": string,"payment_date": string,"payment_mode": string,"reference_no"?: string | null,"settlement_id"?: string | null,"status"?: string,"supplier_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "amount_paise"?: number,"bank_account_id"?: string | null,"business_id"?: string,"cancel_reason"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"credit_note_id"?: string | null,"customer_id"?: string | null,"direction"?: string,"id"?: string,"idempotency_key"?: string | null,"notes"?: string | null,"party_type"?: string,"payment_date"?: string,"payment_mode"?: string,"reference_no"?: string | null,"settlement_id"?: string | null,"status"?: string,"supplier_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_business_credit_note_fk"
      columns: ["business_id","credit_note_id"]
isOneToOne: false
      referencedRelation: "credit_note_refund_balances"
      referencedColumns: ["business_id","credit_note_id"]
    },{
      foreignKeyName: "payments_business_credit_note_fk"
      columns: ["business_id","credit_note_id"]
isOneToOne: false
      referencedRelation: "credit_notes"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "payments_business_id_bank_account_id_fkey"
      columns: ["business_id","bank_account_id"]
isOneToOne: false
      referencedRelation: "account_balances"
      referencedColumns: ["business_id","account_id"]
    },{
      foreignKeyName: "payments_business_id_bank_account_id_fkey"
      columns: ["business_id","bank_account_id"]
isOneToOne: false
      referencedRelation: "bank_accounts"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "payments_business_id_customer_id_fkey"
      columns: ["business_id","customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "payments_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_business_id_settlement_id_fkey"
      columns: ["business_id","settlement_id"]
isOneToOne: false
      referencedRelation: "settlements"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "payments_business_id_supplier_id_fkey"
      columns: ["business_id","supplier_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["business_id","id"]
    }
                  ]
                },"platform_listings": {
                  Row: {
                    "business_id": string,"created_at": string,"created_by": string | null,"id": string,"is_active": boolean,"listing_id": string | null,"platform_sku": string,"selling_account_id": string,"updated_at": string,"variant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"listing_id"?: string | null,"platform_sku": string,"selling_account_id": string,"updated_at"?: string,"variant_id": string
                  }
                  Update: {
                    "business_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"listing_id"?: string | null,"platform_sku"?: string,"selling_account_id"?: string,"updated_at"?: string,"variant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "platform_listings_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "platform_listings_business_id_selling_account_id_fkey"
      columns: ["business_id","selling_account_id"]
isOneToOne: false
      referencedRelation: "selling_accounts"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "platform_listings_business_id_variant_id_fkey"
      columns: ["business_id","variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["business_id","id"]
    }
                  ]
                },"platforms": {
                  Row: {
                    "code": string,"created_at": string,"is_active": boolean,"is_marketplace": boolean,"name": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"is_active"?: boolean,"is_marketplace"?: boolean,"name": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"is_active"?: boolean,"is_marketplace"?: boolean,"name"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"product_variants": {
                  Row: {
                    "barcode": string | null,"business_id": string,"capacity": string | null,"colour": string | null,"created_at": string,"created_by": string | null,"id": string,"is_active": boolean,"low_stock_level": number,"product_id": string,"purchase_price_includes_gst": boolean,"purchase_price_paise": number,"selling_price_includes_gst": boolean,"selling_price_paise": number,"size": string | null,"sku": string,"updated_at": string,"variant_label": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "barcode"?: string | null,"business_id": string,"capacity"?: string | null,"colour"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"low_stock_level"?: number,"product_id": string,"purchase_price_includes_gst"?: boolean,"purchase_price_paise"?: number,"selling_price_includes_gst"?: boolean,"selling_price_paise"?: number,"size"?: string | null,"sku": string,"updated_at"?: string,"variant_label"?: string | null
                  }
                  Update: {
                    "barcode"?: string | null,"business_id"?: string,"capacity"?: string | null,"colour"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"low_stock_level"?: number,"product_id"?: string,"purchase_price_includes_gst"?: boolean,"purchase_price_paise"?: number,"selling_price_includes_gst"?: boolean,"selling_price_paise"?: number,"size"?: string | null,"sku"?: string,"updated_at"?: string,"variant_label"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_variants_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_variants_business_id_product_id_fkey"
      columns: ["business_id","product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["business_id","id"]
    }
                  ]
                },"products": {
                  Row: {
                    "brand": string | null,"business_id": string,"category": string | null,"created_at": string,"created_by": string | null,"description": string | null,"hsn_code": string | null,"id": string,"is_active": boolean,"name": string,"tax_rate_id": string | null,"unit": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand"?: string | null,"business_id": string,"category"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"hsn_code"?: string | null,"id"?: string,"is_active"?: boolean,"name": string,"tax_rate_id"?: string | null,"unit"?: string,"updated_at"?: string
                  }
                  Update: {
                    "brand"?: string | null,"business_id"?: string,"category"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"hsn_code"?: string | null,"id"?: string,"is_active"?: boolean,"name"?: string,"tax_rate_id"?: string | null,"unit"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "products_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "products_tax_rate_id_fkey"
      columns: ["tax_rate_id"]
isOneToOne: false
      referencedRelation: "tax_rates"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"email": string | null,"full_name": string | null,"id": string,"locale": string,"phone": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email"?: string | null,"full_name"?: string | null,"id": string,"locale"?: string,"phone"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string | null,"full_name"?: string | null,"id"?: string,"locale"?: string,"phone"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"purchase_items": {
                  Row: {
                    "business_id": string,"cess_paise": number,"cgst_paise": number,"created_at": string,"discount_bps": number,"discount_paise": number,"hsn_code": string | null,"id": string,"igst_paise": number,"line_total_paise": number,"price_includes_gst": boolean,"product_name": string,"purchase_id": string,"quantity": number,"sgst_paise": number,"tax_rate_bps": number,"tax_rate_id": string | null,"taxable_paise": number,"unit": string,"unit_price_paise": number,"updated_at": string,"variant_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"cess_paise"?: number,"cgst_paise"?: number,"created_at"?: string,"discount_bps"?: number,"discount_paise"?: number,"hsn_code"?: string | null,"id"?: string,"igst_paise"?: number,"line_total_paise": number,"price_includes_gst"?: boolean,"product_name": string,"purchase_id": string,"quantity": number,"sgst_paise"?: number,"tax_rate_bps": number,"tax_rate_id"?: string | null,"taxable_paise": number,"unit"?: string,"unit_price_paise": number,"updated_at"?: string,"variant_id"?: string | null
                  }
                  Update: {
                    "business_id"?: string,"cess_paise"?: number,"cgst_paise"?: number,"created_at"?: string,"discount_bps"?: number,"discount_paise"?: number,"hsn_code"?: string | null,"id"?: string,"igst_paise"?: number,"line_total_paise"?: number,"price_includes_gst"?: boolean,"product_name"?: string,"purchase_id"?: string,"quantity"?: number,"sgst_paise"?: number,"tax_rate_bps"?: number,"tax_rate_id"?: string | null,"taxable_paise"?: number,"unit"?: string,"unit_price_paise"?: number,"updated_at"?: string,"variant_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "purchase_items_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_items_business_id_purchase_id_fkey"
      columns: ["business_id","purchase_id"]
isOneToOne: false
      referencedRelation: "purchase_balances"
      referencedColumns: ["business_id","purchase_id"]
    },{
      foreignKeyName: "purchase_items_business_id_purchase_id_fkey"
      columns: ["business_id","purchase_id"]
isOneToOne: false
      referencedRelation: "purchases"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "purchase_items_business_id_variant_id_fkey"
      columns: ["business_id","variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "purchase_items_tax_rate_id_fkey"
      columns: ["tax_rate_id"]
isOneToOne: false
      referencedRelation: "tax_rates"
      referencedColumns: ["id"]
    }
                  ]
                },"purchases": {
                  Row: {
                    "bill_date": string,"bill_number": string,"business_id": string,"cancel_reason": string | null,"cancelled_at": string | null,"cancelled_by": string | null,"cess_paise": number,"cgst_paise": number,"created_at": string,"created_by": string | null,"discount_paise": number,"due_date": string | null,"finalise_key": string | null,"financial_year": string,"gst_registration_id": string | null,"id": string,"igst_paise": number,"input_tax_credit": string,"notes": string | null,"place_of_supply_state_code": string | null,"round_off_paise": number,"sgst_paise": number,"status": string,"stock_location_id": string | null,"supplier_id": string,"taxable_paise": number,"total_paise": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bill_date": string,"bill_number": string,"business_id": string,"cancel_reason"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"cess_paise"?: number,"cgst_paise"?: number,"created_at"?: string,"created_by"?: string | null,"discount_paise"?: number,"due_date"?: string | null,"finalise_key"?: string | null,"financial_year": string,"gst_registration_id"?: string | null,"id"?: string,"igst_paise"?: number,"input_tax_credit"?: string,"notes"?: string | null,"place_of_supply_state_code"?: string | null,"round_off_paise"?: number,"sgst_paise"?: number,"status"?: string,"stock_location_id"?: string | null,"supplier_id": string,"taxable_paise"?: number,"total_paise"?: number,"updated_at"?: string
                  }
                  Update: {
                    "bill_date"?: string,"bill_number"?: string,"business_id"?: string,"cancel_reason"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"cess_paise"?: number,"cgst_paise"?: number,"created_at"?: string,"created_by"?: string | null,"discount_paise"?: number,"due_date"?: string | null,"finalise_key"?: string | null,"financial_year"?: string,"gst_registration_id"?: string | null,"id"?: string,"igst_paise"?: number,"input_tax_credit"?: string,"notes"?: string | null,"place_of_supply_state_code"?: string | null,"round_off_paise"?: number,"sgst_paise"?: number,"status"?: string,"stock_location_id"?: string | null,"supplier_id"?: string,"taxable_paise"?: number,"total_paise"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "purchases_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchases_business_id_gst_registration_id_fkey"
      columns: ["business_id","gst_registration_id"]
isOneToOne: false
      referencedRelation: "gst_registrations"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "purchases_business_id_supplier_id_fkey"
      columns: ["business_id","supplier_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "purchases_business_stock_location_fk"
      columns: ["business_id","stock_location_id"]
isOneToOne: false
      referencedRelation: "stock_locations"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "purchases_place_of_supply_state_code_fkey"
      columns: ["place_of_supply_state_code"]
isOneToOne: false
      referencedRelation: "states"
      referencedColumns: ["code"]
    }
                  ]
                },"return_items": {
                  Row: {
                    "business_id": string,"condition": string,"created_at": string,"id": string,"invoice_item_id": string | null,"order_item_id": string | null,"quantity": number,"reason": string | null,"refund_amount_paise": number,"return_id": string,"updated_at": string,"variant_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"condition": string,"created_at"?: string,"id"?: string,"invoice_item_id"?: string | null,"order_item_id"?: string | null,"quantity": number,"reason"?: string | null,"refund_amount_paise"?: number,"return_id": string,"updated_at"?: string,"variant_id"?: string | null
                  }
                  Update: {
                    "business_id"?: string,"condition"?: string,"created_at"?: string,"id"?: string,"invoice_item_id"?: string | null,"order_item_id"?: string | null,"quantity"?: number,"reason"?: string | null,"refund_amount_paise"?: number,"return_id"?: string,"updated_at"?: string,"variant_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "return_items_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "return_items_business_id_order_item_id_fkey"
      columns: ["business_id","order_item_id"]
isOneToOne: false
      referencedRelation: "order_items"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "return_items_business_id_return_id_fkey"
      columns: ["business_id","return_id"]
isOneToOne: false
      referencedRelation: "returns"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "return_items_business_id_variant_id_fkey"
      columns: ["business_id","variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "return_items_business_invoice_item_fk"
      columns: ["business_id","invoice_item_id"]
isOneToOne: false
      referencedRelation: "invoice_items"
      referencedColumns: ["business_id","id"]
    }
                  ]
                },"returns": {
                  Row: {
                    "business_id": string,"courier_name": string | null,"created_at": string,"created_by": string | null,"credit_note_id": string | null,"id": string,"invoice_id": string | null,"notes": string | null,"order_id": string,"platform_return_id": string | null,"received_date": string | null,"return_date": string,"return_type": string,"selling_account_id": string | null,"status": string,"tracking_number": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"courier_name"?: string | null,"created_at"?: string,"created_by"?: string | null,"credit_note_id"?: string | null,"id"?: string,"invoice_id"?: string | null,"notes"?: string | null,"order_id": string,"platform_return_id"?: string | null,"received_date"?: string | null,"return_date": string,"return_type": string,"selling_account_id"?: string | null,"status"?: string,"tracking_number"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "business_id"?: string,"courier_name"?: string | null,"created_at"?: string,"created_by"?: string | null,"credit_note_id"?: string | null,"id"?: string,"invoice_id"?: string | null,"notes"?: string | null,"order_id"?: string,"platform_return_id"?: string | null,"received_date"?: string | null,"return_date"?: string,"return_type"?: string,"selling_account_id"?: string | null,"status"?: string,"tracking_number"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "returns_business_id_credit_note_id_fkey"
      columns: ["business_id","credit_note_id"]
isOneToOne: false
      referencedRelation: "credit_note_refund_balances"
      referencedColumns: ["business_id","credit_note_id"]
    },{
      foreignKeyName: "returns_business_id_credit_note_id_fkey"
      columns: ["business_id","credit_note_id"]
isOneToOne: false
      referencedRelation: "credit_notes"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "returns_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "returns_business_id_invoice_id_fkey"
      columns: ["business_id","invoice_id"]
isOneToOne: false
      referencedRelation: "invoice_balances"
      referencedColumns: ["business_id","invoice_id"]
    },{
      foreignKeyName: "returns_business_id_invoice_id_fkey"
      columns: ["business_id","invoice_id"]
isOneToOne: false
      referencedRelation: "invoices"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "returns_business_id_order_id_fkey"
      columns: ["business_id","order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "returns_business_id_selling_account_id_fkey"
      columns: ["business_id","selling_account_id"]
isOneToOne: false
      referencedRelation: "selling_accounts"
      referencedColumns: ["business_id","id"]
    }
                  ]
                },"selling_accounts": {
                  Row: {
                    "account_name": string,"business_id": string,"created_at": string,"created_by": string | null,"gst_registration_id": string | null,"id": string,"is_active": boolean,"platform_code": string,"seller_code": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_name": string,"business_id": string,"created_at"?: string,"created_by"?: string | null,"gst_registration_id"?: string | null,"id"?: string,"is_active"?: boolean,"platform_code": string,"seller_code"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "account_name"?: string,"business_id"?: string,"created_at"?: string,"created_by"?: string | null,"gst_registration_id"?: string | null,"id"?: string,"is_active"?: boolean,"platform_code"?: string,"seller_code"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "selling_accounts_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "selling_accounts_business_id_gst_registration_id_fkey"
      columns: ["business_id","gst_registration_id"]
isOneToOne: false
      referencedRelation: "gst_registrations"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "selling_accounts_platform_code_fkey"
      columns: ["platform_code"]
isOneToOne: false
      referencedRelation: "platforms"
      referencedColumns: ["code"]
    }
                  ]
                },"settlement_lines": {
                  Row: {
                    "amount_paise": number,"business_id": string,"created_at": string,"credit_note_id": string | null,"description": string | null,"external_ref": string | null,"id": string,"invoice_id": string | null,"is_matched": boolean,"line_type": string,"occurred_on": string | null,"order_id": string | null,"order_item_id": string | null,"reference_code": string | null,"settlement_id": string,"tcs_rate_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_paise": number,"business_id": string,"created_at"?: string,"credit_note_id"?: string | null,"description"?: string | null,"external_ref"?: string | null,"id"?: string,"invoice_id"?: string | null,"is_matched"?: boolean,"line_type": string,"occurred_on"?: string | null,"order_id"?: string | null,"order_item_id"?: string | null,"reference_code"?: string | null,"settlement_id": string,"tcs_rate_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "amount_paise"?: number,"business_id"?: string,"created_at"?: string,"credit_note_id"?: string | null,"description"?: string | null,"external_ref"?: string | null,"id"?: string,"invoice_id"?: string | null,"is_matched"?: boolean,"line_type"?: string,"occurred_on"?: string | null,"order_id"?: string | null,"order_item_id"?: string | null,"reference_code"?: string | null,"settlement_id"?: string,"tcs_rate_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "settlement_lines_business_id_credit_note_id_fkey"
      columns: ["business_id","credit_note_id"]
isOneToOne: false
      referencedRelation: "credit_note_refund_balances"
      referencedColumns: ["business_id","credit_note_id"]
    },{
      foreignKeyName: "settlement_lines_business_id_credit_note_id_fkey"
      columns: ["business_id","credit_note_id"]
isOneToOne: false
      referencedRelation: "credit_notes"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "settlement_lines_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "settlement_lines_business_id_invoice_id_fkey"
      columns: ["business_id","invoice_id"]
isOneToOne: false
      referencedRelation: "invoice_balances"
      referencedColumns: ["business_id","invoice_id"]
    },{
      foreignKeyName: "settlement_lines_business_id_invoice_id_fkey"
      columns: ["business_id","invoice_id"]
isOneToOne: false
      referencedRelation: "invoices"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "settlement_lines_business_id_order_id_fkey"
      columns: ["business_id","order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "settlement_lines_business_id_order_item_id_fkey"
      columns: ["business_id","order_item_id"]
isOneToOne: false
      referencedRelation: "order_items"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "settlement_lines_business_id_settlement_id_fkey"
      columns: ["business_id","settlement_id"]
isOneToOne: false
      referencedRelation: "settlements"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "settlement_lines_tcs_rate_id_fkey"
      columns: ["tcs_rate_id"]
isOneToOne: false
      referencedRelation: "tcs_rates"
      referencedColumns: ["id"]
    }
                  ]
                },"settlements": {
                  Row: {
                    "adjustments_paise": number,"business_id": string,"commission_paise": number,"created_at": string,"created_by": string | null,"expected_net_payout_paise": number,"gross_sales_paise": number,"gst_on_fees_paise": number,"has_reconciliation_mismatch": boolean,"id": string,"import_batch_id": string | null,"net_payout_paise": number,"notes": string | null,"other_fees_paise": number,"payout_date": string | null,"payout_reference": string | null,"period_end": string,"period_start": string,"platform_code": string,"reconciliation_diff_paise": number,"returns_paise": number,"reversal_reason": string | null,"reversed_at": string | null,"reversed_by": string | null,"selling_account_id": string,"settlement_ref": string,"shipping_paise": number,"status": string,"tcs_paise": number,"tds_paise": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "adjustments_paise"?: number,"business_id": string,"commission_paise"?: number,"created_at"?: string,"created_by"?: string | null,"expected_net_payout_paise"?: number,"gross_sales_paise"?: number,"gst_on_fees_paise"?: number,"has_reconciliation_mismatch"?: boolean,"id"?: string,"import_batch_id"?: string | null,"net_payout_paise"?: number,"notes"?: string | null,"other_fees_paise"?: number,"payout_date"?: string | null,"payout_reference"?: string | null,"period_end": string,"period_start": string,"platform_code": string,"reconciliation_diff_paise"?: number,"returns_paise"?: number,"reversal_reason"?: string | null,"reversed_at"?: string | null,"reversed_by"?: string | null,"selling_account_id": string,"settlement_ref": string,"shipping_paise"?: number,"status"?: string,"tcs_paise"?: number,"tds_paise"?: number,"updated_at"?: string
                  }
                  Update: {
                    "adjustments_paise"?: number,"business_id"?: string,"commission_paise"?: number,"created_at"?: string,"created_by"?: string | null,"expected_net_payout_paise"?: number,"gross_sales_paise"?: number,"gst_on_fees_paise"?: number,"has_reconciliation_mismatch"?: boolean,"id"?: string,"import_batch_id"?: string | null,"net_payout_paise"?: number,"notes"?: string | null,"other_fees_paise"?: number,"payout_date"?: string | null,"payout_reference"?: string | null,"period_end"?: string,"period_start"?: string,"platform_code"?: string,"reconciliation_diff_paise"?: number,"returns_paise"?: number,"reversal_reason"?: string | null,"reversed_at"?: string | null,"reversed_by"?: string | null,"selling_account_id"?: string,"settlement_ref"?: string,"shipping_paise"?: number,"status"?: string,"tcs_paise"?: number,"tds_paise"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "settlements_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "settlements_business_id_import_batch_id_fkey"
      columns: ["business_id","import_batch_id"]
isOneToOne: false
      referencedRelation: "import_batches"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "settlements_business_id_selling_account_id_fkey"
      columns: ["business_id","selling_account_id"]
isOneToOne: false
      referencedRelation: "selling_accounts"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "settlements_platform_code_fkey"
      columns: ["platform_code"]
isOneToOne: false
      referencedRelation: "platforms"
      referencedColumns: ["code"]
    }
                  ]
                },"states": {
                  Row: {
                    "code": string,"created_at": string,"is_active": boolean,"is_union_territory": boolean,"name": string,"short_code": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"is_active"?: boolean,"is_union_territory"?: boolean,"name": string,"short_code": string,"updated_at"?: string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"is_active"?: boolean,"is_union_territory"?: boolean,"name"?: string,"short_code"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"stock_locations": {
                  Row: {
                    "address": string | null,"business_id": string,"created_at": string,"created_by": string | null,"id": string,"is_active": boolean,"location_type": string,"name": string,"platform_code": string | null,"state_code": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"business_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"location_type": string,"name": string,"platform_code"?: string | null,"state_code"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "address"?: string | null,"business_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"location_type"?: string,"name"?: string,"platform_code"?: string | null,"state_code"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_locations_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_locations_platform_code_fkey"
      columns: ["platform_code"]
isOneToOne: false
      referencedRelation: "platforms"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "stock_locations_state_code_fkey"
      columns: ["state_code"]
isOneToOne: false
      referencedRelation: "states"
      referencedColumns: ["code"]
    }
                  ]
                },"stock_movements": {
                  Row: {
                    "business_id": string,"condition": string,"created_at": string,"created_by": string | null,"id": string,"location_id": string,"movement_type": string,"notes": string | null,"occurred_at": string,"quantity": number,"reference_id": string | null,"reference_type": string | null,"reversal_of_id": string | null,"unit_cost_paise": number | null,"variant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"condition"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"location_id": string,"movement_type": string,"notes"?: string | null,"occurred_at"?: string,"quantity": number,"reference_id"?: string | null,"reference_type"?: string | null,"reversal_of_id"?: string | null,"unit_cost_paise"?: number | null,"variant_id": string
                  }
                  Update: {
                    "business_id"?: string,"condition"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"location_id"?: string,"movement_type"?: string,"notes"?: string | null,"occurred_at"?: string,"quantity"?: number,"reference_id"?: string | null,"reference_type"?: string | null,"reversal_of_id"?: string | null,"unit_cost_paise"?: number | null,"variant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_movements_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_movements_business_id_location_id_fkey"
      columns: ["business_id","location_id"]
isOneToOne: false
      referencedRelation: "stock_locations"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "stock_movements_business_id_reversal_of_id_fkey"
      columns: ["business_id","reversal_of_id"]
isOneToOne: false
      referencedRelation: "stock_movements"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "stock_movements_business_id_variant_id_fkey"
      columns: ["business_id","variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["business_id","id"]
    }
                  ]
                },"supplier_return_items": {
                  Row: {
                    "business_id": string,"cgst_paise": number,"created_at": string,"id": string,"igst_paise": number,"line_total_paise": number,"purchase_item_id": string,"quantity": number,"sgst_paise": number,"supplier_return_id": string,"tax_rate_bps": number,"taxable_paise": number,"unit_price_paise": number,"updated_at": string,"variant_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"cgst_paise"?: number,"created_at"?: string,"id"?: string,"igst_paise"?: number,"line_total_paise"?: number,"purchase_item_id": string,"quantity": number,"sgst_paise"?: number,"supplier_return_id": string,"tax_rate_bps": number,"taxable_paise"?: number,"unit_price_paise": number,"updated_at"?: string,"variant_id"?: string | null
                  }
                  Update: {
                    "business_id"?: string,"cgst_paise"?: number,"created_at"?: string,"id"?: string,"igst_paise"?: number,"line_total_paise"?: number,"purchase_item_id"?: string,"quantity"?: number,"sgst_paise"?: number,"supplier_return_id"?: string,"tax_rate_bps"?: number,"taxable_paise"?: number,"unit_price_paise"?: number,"updated_at"?: string,"variant_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "supplier_return_items_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "supplier_return_items_business_id_purchase_item_id_fkey"
      columns: ["business_id","purchase_item_id"]
isOneToOne: false
      referencedRelation: "purchase_items"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "supplier_return_items_business_id_supplier_return_id_fkey"
      columns: ["business_id","supplier_return_id"]
isOneToOne: false
      referencedRelation: "supplier_returns"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "supplier_return_items_business_id_variant_id_fkey"
      columns: ["business_id","variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["business_id","id"]
    }
                  ]
                },"supplier_returns": {
                  Row: {
                    "business_id": string,"cgst_paise": number,"created_at": string,"created_by": string | null,"id": string,"igst_paise": number,"purchase_id": string,"reason": string | null,"return_date": string,"round_off_paise": number,"sgst_paise": number,"status": string,"stock_location_id": string,"supplier_id": string,"taxable_paise": number,"total_paise": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"cgst_paise"?: number,"created_at"?: string,"created_by"?: string | null,"id"?: string,"igst_paise"?: number,"purchase_id": string,"reason"?: string | null,"return_date": string,"round_off_paise"?: number,"sgst_paise"?: number,"status"?: string,"stock_location_id": string,"supplier_id": string,"taxable_paise"?: number,"total_paise"?: number,"updated_at"?: string
                  }
                  Update: {
                    "business_id"?: string,"cgst_paise"?: number,"created_at"?: string,"created_by"?: string | null,"id"?: string,"igst_paise"?: number,"purchase_id"?: string,"reason"?: string | null,"return_date"?: string,"round_off_paise"?: number,"sgst_paise"?: number,"status"?: string,"stock_location_id"?: string,"supplier_id"?: string,"taxable_paise"?: number,"total_paise"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "supplier_returns_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "supplier_returns_business_id_purchase_id_fkey"
      columns: ["business_id","purchase_id"]
isOneToOne: false
      referencedRelation: "purchase_balances"
      referencedColumns: ["business_id","purchase_id"]
    },{
      foreignKeyName: "supplier_returns_business_id_purchase_id_fkey"
      columns: ["business_id","purchase_id"]
isOneToOne: false
      referencedRelation: "purchases"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "supplier_returns_business_id_stock_location_id_fkey"
      columns: ["business_id","stock_location_id"]
isOneToOne: false
      referencedRelation: "stock_locations"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "supplier_returns_business_id_supplier_id_fkey"
      columns: ["business_id","supplier_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["business_id","id"]
    }
                  ]
                },"suppliers": {
                  Row: {
                    "address_line1": string | null,"address_line2": string | null,"business_id": string,"city": string | null,"contact_name": string | null,"created_at": string,"created_by": string | null,"email": string | null,"gstin": string | null,"id": string,"is_active": boolean,"name": string,"phone": string | null,"pincode": string | null,"state_code": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address_line1"?: string | null,"address_line2"?: string | null,"business_id": string,"city"?: string | null,"contact_name"?: string | null,"created_at"?: string,"created_by"?: string | null,"email"?: string | null,"gstin"?: string | null,"id"?: string,"is_active"?: boolean,"name": string,"phone"?: string | null,"pincode"?: string | null,"state_code"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "address_line1"?: string | null,"address_line2"?: string | null,"business_id"?: string,"city"?: string | null,"contact_name"?: string | null,"created_at"?: string,"created_by"?: string | null,"email"?: string | null,"gstin"?: string | null,"id"?: string,"is_active"?: boolean,"name"?: string,"phone"?: string | null,"pincode"?: string | null,"state_code"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "suppliers_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "suppliers_state_code_fkey"
      columns: ["state_code"]
isOneToOne: false
      referencedRelation: "states"
      referencedColumns: ["code"]
    }
                  ]
                },"tax_rates": {
                  Row: {
                    "cgst_bps": number,"created_at": string,"effective_from": string,"effective_to": string | null,"id": string,"igst_bps": number,"label": string,"notes": string | null,"rate_bps": number,"sgst_bps": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cgst_bps": number,"created_at"?: string,"effective_from": string,"effective_to"?: string | null,"id"?: string,"igst_bps": number,"label": string,"notes"?: string | null,"rate_bps": number,"sgst_bps": number,"updated_at"?: string
                  }
                  Update: {
                    "cgst_bps"?: number,"created_at"?: string,"effective_from"?: string,"effective_to"?: string | null,"id"?: string,"igst_bps"?: number,"label"?: string,"notes"?: string | null,"rate_bps"?: number,"sgst_bps"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"tcs_rates": {
                  Row: {
                    "cgst_bps": number,"created_at": string,"effective_from": string,"effective_to": string | null,"id": string,"igst_bps": number,"label": string,"notes": string | null,"rate_bps": number,"sgst_bps": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cgst_bps": number,"created_at"?: string,"effective_from": string,"effective_to"?: string | null,"id"?: string,"igst_bps": number,"label": string,"notes"?: string | null,"rate_bps": number,"sgst_bps": number,"updated_at"?: string
                  }
                  Update: {
                    "cgst_bps"?: number,"created_at"?: string,"effective_from"?: string,"effective_to"?: string | null,"id"?: string,"igst_bps"?: number,"label"?: string,"notes"?: string | null,"rate_bps"?: number,"sgst_bps"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            "account_balances": {
                  Row: {
                    "account_id": string,"account_name": string,"account_number": string | null,"account_type": string,"balance_paise": number | null,"bank_name": string | null,"business_id": string,"ifsc_code": string | null,"is_active": boolean,"is_default": boolean,"opening_balance_paise": number,"upi_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                           "account_id"?: string | null,"account_name"?: string | null,"account_number"?: string | null,"account_type"?: string | null,"balance_paise"?: never,"bank_name"?: string | null,"business_id"?: string | null,"ifsc_code"?: string | null,"is_active"?: boolean | null,"is_default"?: boolean | null,"opening_balance_paise"?: number | null,"upi_id"?: string | null
                         }
                        Update: {
                           "account_id"?: string | null,"account_name"?: string | null,"account_number"?: string | null,"account_type"?: string | null,"balance_paise"?: never,"bank_name"?: string | null,"business_id"?: string | null,"ifsc_code"?: string | null,"is_active"?: boolean | null,"is_default"?: boolean | null,"opening_balance_paise"?: number | null,"upi_id"?: string | null
                         }
                        Relationships: [
                    {
      foreignKeyName: "bank_accounts_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    }
                  ]
                },"credit_note_refund_balances": {
                  Row: {
                    "business_id": string,"credit_note_id": string,"invoice_id": string | null,"refund_status": string | null,"refundable_paise": number | null,"refunded_paise": number,"settlement_mode": string,"status": string,"total_paise": number
                  }
                  ComputedFields: never
                  Insert: {
                           "business_id"?: string | null,"credit_note_id"?: string | null,"invoice_id"?: string | null,"refund_status"?: never,"refundable_paise"?: never,"refunded_paise"?: never,"settlement_mode"?: string | null,"status"?: string | null,"total_paise"?: number | null
                         }
                        Update: {
                           "business_id"?: string | null,"credit_note_id"?: string | null,"invoice_id"?: string | null,"refund_status"?: never,"refundable_paise"?: never,"refunded_paise"?: never,"settlement_mode"?: string | null,"status"?: string | null,"total_paise"?: number | null
                         }
                        Relationships: [
                    {
      foreignKeyName: "credit_notes_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "credit_notes_business_id_invoice_id_fkey"
      columns: ["business_id","invoice_id"]
isOneToOne: false
      referencedRelation: "invoice_balances"
      referencedColumns: ["business_id","invoice_id"]
    },{
      foreignKeyName: "credit_notes_business_id_invoice_id_fkey"
      columns: ["business_id","invoice_id"]
isOneToOne: false
      referencedRelation: "invoices"
      referencedColumns: ["business_id","id"]
    }
                  ]
                },"invoice_balances": {
                  Row: {
                    "business_id": string,"credited_paise": number,"due_paise": number | null,"invoice_id": string,"paid_paise": number,"total_paise": number
                  }
                  ComputedFields: never
                  Insert: {
                           "business_id"?: string | null,"credited_paise"?: never,"due_paise"?: never,"invoice_id"?: string | null,"paid_paise"?: never,"total_paise"?: number | null
                         }
                        Update: {
                           "business_id"?: string | null,"credited_paise"?: never,"due_paise"?: never,"invoice_id"?: string | null,"paid_paise"?: never,"total_paise"?: number | null
                         }
                        Relationships: [
                    {
      foreignKeyName: "invoices_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    }
                  ]
                },"purchase_balances": {
                  Row: {
                    "business_id": string,"due_paise": number | null,"paid_paise": number,"purchase_id": string,"returned_paise": number,"total_paise": number
                  }
                  ComputedFields: never
                  Insert: {
                           "business_id"?: string | null,"due_paise"?: never,"paid_paise"?: never,"purchase_id"?: string | null,"returned_paise"?: never,"total_paise"?: number | null
                         }
                        Update: {
                           "business_id"?: string | null,"due_paise"?: never,"paid_paise"?: never,"purchase_id"?: string | null,"returned_paise"?: never,"total_paise"?: number | null
                         }
                        Relationships: [
                    {
      foreignKeyName: "purchases_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    }
                  ]
                },"stock_balances": {
                  Row: {
                    "business_id": string,"damaged_qty": number,"location_id": string,"sellable_qty": number,"total_qty": number,"variant_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "stock_movements_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_movements_business_id_location_id_fkey"
      columns: ["business_id","location_id"]
isOneToOne: false
      referencedRelation: "stock_locations"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "stock_movements_business_id_variant_id_fkey"
      columns: ["business_id","variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["business_id","id"]
    }
                  ]
                }
          }
          Functions: {
            "cancel_invoice":
{ Args: { "p_invoice_id": string,"p_reason": string }; Returns: Json
                           },
"cancel_purchase":
{ Args: { "p_purchase_id": string,"p_reason": string }; Returns: Json
                           },
"create_business":
{ Args: { "p_default_state_code"?: string,"p_email"?: string,"p_enrolment_no"?: string,"p_legal_name"?: string,"p_name": string,"p_phone"?: string }; Returns: string
                           },
"create_direct_return":
{ Args: { "p_invoice_id": string,"p_items": Json,"p_notes"?: string,"p_return_date": string,"p_return_type": string }; Returns: string
                           },
"create_supplier_return":
{ Args: { "p_items": Json,"p_purchase_id": string,"p_reason": string,"p_return_date": string }; Returns: string
                           },
"finalise_invoice":
{ Args: { "p_finalise_key"?: string,"p_invoice_id": string }; Returns: Json
                           },
"finalise_purchase":
{ Args: { "p_finalise_key"?: string,"p_purchase_id": string }; Returns: Json
                           },
"import_meesho_returns_batch":
{ Args: { "p_business_id": string,"p_column_map"?: Json,"p_file_hash"?: string,"p_file_name"?: string,"p_idempotency_key"?: string,"p_rows"?: Json,"p_selling_account_id": string,"p_stock_location_id": string,"p_storage_path"?: string }; Returns: Json
                           },
"import_meesho_sales_batch":
{ Args: { "p_business_id": string,"p_column_map"?: Json,"p_file_hash"?: string,"p_file_name"?: string,"p_gst_registration_id"?: string,"p_idempotency_key"?: string,"p_rows"?: Json,"p_selling_account_id": string,"p_stock_location_id": string,"p_storage_path"?: string }; Returns: Json
                           },
"import_meesho_settlements_batch":
{ Args: { "p_business_id": string,"p_column_map"?: Json,"p_file_hash"?: string,"p_file_name"?: string,"p_idempotency_key"?: string,"p_rows"?: Json,"p_selling_account_id": string,"p_storage_path"?: string }; Returns: Json
                           },
"import_products_csv_atomic":
{ Args: { "p_business_id": string,"p_rows": Json }; Returns: Json
                           },
"issue_credit_note_from_return":
{ Args: { "p_credit_note_date": string,"p_finalise_key"?: string,"p_return_id": string,"p_settlement_mode"?: string }; Returns: Json
                           },
"next_invoice_number":
{ Args: { "p_series_id": string }; Returns: string
                           },
"record_credit_note_refund":
{ Args: { "p_amount_paise": number,"p_bank_account_id": string,"p_credit_note_id": string,"p_idempotency_key"?: string,"p_notes"?: string,"p_payment_date": string,"p_payment_mode": string,"p_reference_no"?: string }; Returns: Json
                           },
"record_payment_with_allocations":
{ Args: { "p_allocations"?: Json,"p_amount_paise"?: number,"p_bank_account_id": string,"p_business_id": string,"p_customer_id"?: string,"p_direction": string,"p_idempotency_key"?: string,"p_notes"?: string,"p_party_type": string,"p_payment_date"?: string,"p_payment_mode"?: string,"p_reference_no"?: string,"p_supplier_id"?: string }; Returns: Json
                           },
"record_stock_movement":
{ Args: { "p_action": string,"p_business_id": string,"p_location_id": string,"p_notes"?: string,"p_quantity": number,"p_variant_id": string }; Returns: string
                           },
"reverse_import_batch":
{ Args: { "p_batch_id": string,"p_reason": string }; Returns: Json
                           },
"save_draft_invoice_atomic":
{ Args: { "p_business_id": string,"p_buyer_snapshot"?: Json,"p_customer_id"?: string,"p_gst_registration_id"?: string,"p_invoice_date"?: string,"p_invoice_id"?: string,"p_items"?: Json,"p_notes"?: string,"p_place_of_supply_state_code"?: string,"p_stock_location_id"?: string }; Returns: string
                           },
"save_draft_purchase_atomic":
{ Args: { "p_bill_date"?: string,"p_bill_number"?: string,"p_business_id": string,"p_gst_registration_id"?: string,"p_input_tax_credit"?: string,"p_items"?: Json,"p_notes"?: string,"p_purchase_id"?: string,"p_stock_location_id"?: string,"p_supplier_id"?: string }; Returns: string
                           },
"setup_business":
{ Args: { "p_address_line1": string,"p_address_line2": string,"p_city": string,"p_enrolment_no": string,"p_gstin": string,"p_has_gstin": boolean,"p_idempotency_key"?: string,"p_invoice_prefix": string,"p_legal_name": string,"p_name": string,"p_phone": string,"p_pincode": string,"p_selling_accounts": Json,"p_state_code": string }; Returns: string
                           },
"transfer_stock":
{ Args: { "p_business_id": string,"p_from_location_id": string,"p_notes"?: string,"p_quantity": number,"p_to_location_id": string,"p_variant_id": string }; Returns: undefined
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const
