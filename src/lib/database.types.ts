
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "assets": {
                  Row: {
                    "created_at": string,"created_by": string | null,"drink_id": string | null,"external_url": string | null,"id": string,"kind": Database["public"]['Enums']["asset_kind"],"marketing_ok": boolean,"series_id": string | null,"sort_order": number,"storage_path": string | null,"title": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"drink_id"?: string | null,"external_url"?: string | null,"id"?: string,"kind": Database["public"]['Enums']["asset_kind"],"marketing_ok"?: boolean,"series_id"?: string | null,"sort_order"?: number,"storage_path"?: string | null,"title"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"drink_id"?: string | null,"external_url"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["asset_kind"],"marketing_ok"?: boolean,"series_id"?: string | null,"sort_order"?: number,"storage_path"?: string | null,"title"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "assets_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assets_drink_id_fkey"
      columns: ["drink_id"]
isOneToOne: false
      referencedRelation: "drinks"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assets_drink_id_fkey"
      columns: ["drink_id"]
isOneToOne: false
      referencedRelation: "launch_schedule"
      referencedColumns: ["drink_id"]
    },{
      foreignKeyName: "assets_series_id_fkey"
      columns: ["series_id"]
isOneToOne: false
      referencedRelation: "launch_schedule"
      referencedColumns: ["series_id"]
    },{
      foreignKeyName: "assets_series_id_fkey"
      columns: ["series_id"]
isOneToOne: false
      referencedRelation: "series"
      referencedColumns: ["id"]
    }
                  ]
                },"brands": {
                  Row: {
                    "created_at": string,"cup_sizes": (Database["public"]['Enums']["cup_size"])[],"id": string,"name": string,"name_en": string | null,"slug": string,"sort_order": number,"theme": NonNullable<Json>,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"cup_sizes"?: (Database["public"]['Enums']["cup_size"])[],"id"?: string,"name": string,"name_en"?: string | null,"slug": string,"sort_order"?: number,"theme"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"cup_sizes"?: (Database["public"]['Enums']["cup_size"])[],"id"?: string,"name"?: string,"name_en"?: string | null,"slug"?: string,"sort_order"?: number,"theme"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"change_log": {
                  Row: {
                    "action": string,"actor_id": string | null,"changed_at": string,"id": number,"new_data": Json | null,"old_data": Json | null,"row_id": string | null,"table_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"changed_at"?: string,"id"?: never,"new_data"?: Json | null,"old_data"?: Json | null,"row_id"?: string | null,"table_name": string
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"changed_at"?: string,"id"?: never,"new_data"?: Json | null,"old_data"?: Json | null,"row_id"?: string | null,"table_name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"drinks": {
                  Row: {
                    "code": string | null,"created_at": string,"created_by": string | null,"flavor": string | null,"id": string,"image_path": string | null,"mouthfeel": string | null,"name": string,"name_en": string | null,"pitch": string | null,"pitch_en": string | null,"prep_notes": string | null,"series_id": string,"sort_order": number,"status": Database["public"]['Enums']["product_status"],"updated_at": string,"updated_by": string | null,"visual": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "code"?: string | null,"created_at"?: string,"created_by"?: string | null,"flavor"?: string | null,"id"?: string,"image_path"?: string | null,"mouthfeel"?: string | null,"name": string,"name_en"?: string | null,"pitch"?: string | null,"pitch_en"?: string | null,"prep_notes"?: string | null,"series_id": string,"sort_order"?: number,"status"?: Database["public"]['Enums']["product_status"],"updated_at"?: string,"updated_by"?: string | null,"visual"?: string | null
                  }
                  Update: {
                    "code"?: string | null,"created_at"?: string,"created_by"?: string | null,"flavor"?: string | null,"id"?: string,"image_path"?: string | null,"mouthfeel"?: string | null,"name"?: string,"name_en"?: string | null,"pitch"?: string | null,"pitch_en"?: string | null,"prep_notes"?: string | null,"series_id"?: string,"sort_order"?: number,"status"?: Database["public"]['Enums']["product_status"],"updated_at"?: string,"updated_by"?: string | null,"visual"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "drinks_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "drinks_series_id_fkey"
      columns: ["series_id"]
isOneToOne: false
      referencedRelation: "launch_schedule"
      referencedColumns: ["series_id"]
    },{
      foreignKeyName: "drinks_series_id_fkey"
      columns: ["series_id"]
isOneToOne: false
      referencedRelation: "series"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "drinks_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"ingredient_categories": {
                  Row: {
                    "id": string,"name": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"name": string,"sort_order"?: number
                  }
                  Update: {
                    "id"?: string,"name"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    
                  ]
                },"ingredients": {
                  Row: {
                    "brand_id": string | null,"category_id": string | null,"code": string | null,"created_at": string,"default_amount": number | null,"default_unit": string | null,"flavor": string | null,"flavor_source": string | null,"id": string,"image_path": string | null,"is_active": boolean,"is_prep": boolean,"kcal_per_100g": number | null,"main_source": string | null,"mouthfeel": string | null,"name": string,"name_en": string | null,"origin": string | null,"process": string | null,"status": string,"storage_note": string | null,"sugar_g_per_100g": number | null,"supplier": string | null,"updated_at": string,"visual": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id"?: string | null,"category_id"?: string | null,"code"?: string | null,"created_at"?: string,"default_amount"?: number | null,"default_unit"?: string | null,"flavor"?: string | null,"flavor_source"?: string | null,"id"?: string,"image_path"?: string | null,"is_active"?: boolean,"is_prep"?: boolean,"kcal_per_100g"?: number | null,"main_source"?: string | null,"mouthfeel"?: string | null,"name": string,"name_en"?: string | null,"origin"?: string | null,"process"?: string | null,"status"?: string,"storage_note"?: string | null,"sugar_g_per_100g"?: number | null,"supplier"?: string | null,"updated_at"?: string,"visual"?: string | null
                  }
                  Update: {
                    "brand_id"?: string | null,"category_id"?: string | null,"code"?: string | null,"created_at"?: string,"default_amount"?: number | null,"default_unit"?: string | null,"flavor"?: string | null,"flavor_source"?: string | null,"id"?: string,"image_path"?: string | null,"is_active"?: boolean,"is_prep"?: boolean,"kcal_per_100g"?: number | null,"main_source"?: string | null,"mouthfeel"?: string | null,"name"?: string,"name_en"?: string | null,"origin"?: string | null,"process"?: string | null,"status"?: string,"storage_note"?: string | null,"sugar_g_per_100g"?: number | null,"supplier"?: string | null,"updated_at"?: string,"visual"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "ingredients_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ingredients_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "launch_schedule"
      referencedColumns: ["brand_id"]
    },{
      foreignKeyName: "ingredients_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "ingredient_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ingredients_default_unit_fkey"
      columns: ["default_unit"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["code"]
    }
                  ]
                },"launches": {
                  Row: {
                    "campaign": string | null,"cost": number | null,"created_at": string,"created_by": string | null,"currency": string | null,"drink_id": string,"end_date": string | null,"id": string,"kind": Database["public"]['Enums']["launch_kind"],"launch_date": string | null,"market_id": string,"note": string | null,"price": number | null,"status": Database["public"]['Enums']["launch_status"],"stores_note": string | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "campaign"?: string | null,"cost"?: number | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string | null,"drink_id": string,"end_date"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["launch_kind"],"launch_date"?: string | null,"market_id": string,"note"?: string | null,"price"?: number | null,"status"?: Database["public"]['Enums']["launch_status"],"stores_note"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "campaign"?: string | null,"cost"?: number | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string | null,"drink_id"?: string,"end_date"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["launch_kind"],"launch_date"?: string | null,"market_id"?: string,"note"?: string | null,"price"?: number | null,"status"?: Database["public"]['Enums']["launch_status"],"stores_note"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "launches_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "launches_drink_id_fkey"
      columns: ["drink_id"]
isOneToOne: false
      referencedRelation: "drinks"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "launches_drink_id_fkey"
      columns: ["drink_id"]
isOneToOne: false
      referencedRelation: "launch_schedule"
      referencedColumns: ["drink_id"]
    },{
      foreignKeyName: "launches_market_id_fkey"
      columns: ["market_id"]
isOneToOne: false
      referencedRelation: "launch_schedule"
      referencedColumns: ["market_id"]
    },{
      foreignKeyName: "launches_market_id_fkey"
      columns: ["market_id"]
isOneToOne: false
      referencedRelation: "markets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "launches_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"markets": {
                  Row: {
                    "brand_id": string,"code": string,"created_at": string,"id": string,"is_active": boolean,"level": string,"name": string,"name_en": string | null,"note": string | null,"parent_id": string | null,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"code": string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"level"?: string,"name": string,"name_en"?: string | null,"note"?: string | null,"parent_id"?: string | null,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "brand_id"?: string,"code"?: string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"level"?: string,"name"?: string,"name_en"?: string | null,"note"?: string | null,"parent_id"?: string | null,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "markets_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "markets_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "launch_schedule"
      referencedColumns: ["brand_id"]
    },{
      foreignKeyName: "markets_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "launch_schedule"
      referencedColumns: ["market_id"]
    },{
      foreignKeyName: "markets_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "markets"
      referencedColumns: ["id"]
    }
                  ]
                },"prep_recipe_items": {
                  Row: {
                    "amount": number | null,"id": string,"ingredient_id": string,"note": string | null,"prep_recipe_id": string,"sort_order": number,"unit": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount"?: number | null,"id"?: string,"ingredient_id": string,"note"?: string | null,"prep_recipe_id": string,"sort_order"?: number,"unit": string
                  }
                  Update: {
                    "amount"?: number | null,"id"?: string,"ingredient_id"?: string,"note"?: string | null,"prep_recipe_id"?: string,"sort_order"?: number,"unit"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "prep_recipe_items_ingredient_id_fkey"
      columns: ["ingredient_id"]
isOneToOne: false
      referencedRelation: "drink_main_ingredients"
      referencedColumns: ["ingredient_id"]
    },{
      foreignKeyName: "prep_recipe_items_ingredient_id_fkey"
      columns: ["ingredient_id"]
isOneToOne: false
      referencedRelation: "ingredients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "prep_recipe_items_prep_recipe_id_fkey"
      columns: ["prep_recipe_id"]
isOneToOne: false
      referencedRelation: "prep_recipes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "prep_recipe_items_unit_fkey"
      columns: ["unit"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["code"]
    }
                  ]
                },"prep_recipes": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"ingredient_id": string,"is_current": boolean,"method": string | null,"notes": string | null,"shelf_life": string | null,"updated_at": string,"updated_by": string | null,"version": number,"yield_amount": number | null,"yield_unit": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"ingredient_id": string,"is_current"?: boolean,"method"?: string | null,"notes"?: string | null,"shelf_life"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"version"?: number,"yield_amount"?: number | null,"yield_unit"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"ingredient_id"?: string,"is_current"?: boolean,"method"?: string | null,"notes"?: string | null,"shelf_life"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"version"?: number,"yield_amount"?: number | null,"yield_unit"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "prep_recipes_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "prep_recipes_ingredient_id_fkey"
      columns: ["ingredient_id"]
isOneToOne: false
      referencedRelation: "drink_main_ingredients"
      referencedColumns: ["ingredient_id"]
    },{
      foreignKeyName: "prep_recipes_ingredient_id_fkey"
      columns: ["ingredient_id"]
isOneToOne: false
      referencedRelation: "ingredients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "prep_recipes_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "prep_recipes_yield_unit_fkey"
      columns: ["yield_unit"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["code"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"display_name": string | null,"email": string,"id": string,"role": Database["public"]['Enums']["app_role"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"display_name"?: string | null,"email": string,"id": string,"role"?: Database["public"]['Enums']["app_role"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"display_name"?: string | null,"email"?: string,"id"?: string,"role"?: Database["public"]['Enums']["app_role"],"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"recipe_items": {
                  Row: {
                    "amount": number | null,"id": string,"ingredient_id": string,"is_main": boolean,"note": string | null,"recipe_id": string,"sort_order": number,"step": string | null,"topping_amount": number | null,"unit": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount"?: number | null,"id"?: string,"ingredient_id": string,"is_main"?: boolean,"note"?: string | null,"recipe_id": string,"sort_order"?: number,"step"?: string | null,"topping_amount"?: number | null,"unit": string
                  }
                  Update: {
                    "amount"?: number | null,"id"?: string,"ingredient_id"?: string,"is_main"?: boolean,"note"?: string | null,"recipe_id"?: string,"sort_order"?: number,"step"?: string | null,"topping_amount"?: number | null,"unit"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "recipe_items_ingredient_id_fkey"
      columns: ["ingredient_id"]
isOneToOne: false
      referencedRelation: "drink_main_ingredients"
      referencedColumns: ["ingredient_id"]
    },{
      foreignKeyName: "recipe_items_ingredient_id_fkey"
      columns: ["ingredient_id"]
isOneToOne: false
      referencedRelation: "ingredients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recipe_items_recipe_id_fkey"
      columns: ["recipe_id"]
isOneToOne: false
      referencedRelation: "recipes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recipe_items_unit_fkey"
      columns: ["unit"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["code"]
    }
                  ]
                },"recipe_sweetness": {
                  Row: {
                    "amount": number | null,"level_id": string,"recipe_id": string,"sugar_key": string | null,"topping_amount": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount"?: number | null,"level_id": string,"recipe_id": string,"sugar_key"?: string | null,"topping_amount"?: number | null
                  }
                  Update: {
                    "amount"?: number | null,"level_id"?: string,"recipe_id"?: string,"sugar_key"?: string | null,"topping_amount"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "recipe_sweetness_level_id_fkey"
      columns: ["level_id"]
isOneToOne: false
      referencedRelation: "sweetness_levels"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recipe_sweetness_recipe_id_fkey"
      columns: ["recipe_id"]
isOneToOne: false
      referencedRelation: "recipes"
      referencedColumns: ["id"]
    }
                  ]
                },"recipes": {
                  Row: {
                    "brew_notes": string | null,"created_at": string,"created_by": string | null,"cup_size": Database["public"]['Enums']["cup_size"],"cup_volume_ml": number | null,"drink_id": string,"effective_date": string | null,"id": string,"is_current": boolean,"market_id": string | null,"notes": string | null,"steep_seconds": number | null,"sugar_ingredient_id": string | null,"sugar_unit": string,"tea_grams": number | null,"tea_ingredient_id": string | null,"temp": Database["public"]['Enums']["serve_temp"],"topping_note": string | null,"updated_at": string,"updated_by": string | null,"version": number,"water_ml": number | null,"water_temp_c": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "brew_notes"?: string | null,"created_at"?: string,"created_by"?: string | null,"cup_size"?: Database["public"]['Enums']["cup_size"],"cup_volume_ml"?: number | null,"drink_id": string,"effective_date"?: string | null,"id"?: string,"is_current"?: boolean,"market_id"?: string | null,"notes"?: string | null,"steep_seconds"?: number | null,"sugar_ingredient_id"?: string | null,"sugar_unit"?: string,"tea_grams"?: number | null,"tea_ingredient_id"?: string | null,"temp"?: Database["public"]['Enums']["serve_temp"],"topping_note"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"version"?: number,"water_ml"?: number | null,"water_temp_c"?: number | null
                  }
                  Update: {
                    "brew_notes"?: string | null,"created_at"?: string,"created_by"?: string | null,"cup_size"?: Database["public"]['Enums']["cup_size"],"cup_volume_ml"?: number | null,"drink_id"?: string,"effective_date"?: string | null,"id"?: string,"is_current"?: boolean,"market_id"?: string | null,"notes"?: string | null,"steep_seconds"?: number | null,"sugar_ingredient_id"?: string | null,"sugar_unit"?: string,"tea_grams"?: number | null,"tea_ingredient_id"?: string | null,"temp"?: Database["public"]['Enums']["serve_temp"],"topping_note"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"version"?: number,"water_ml"?: number | null,"water_temp_c"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "recipes_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recipes_drink_id_fkey"
      columns: ["drink_id"]
isOneToOne: false
      referencedRelation: "drinks"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recipes_drink_id_fkey"
      columns: ["drink_id"]
isOneToOne: false
      referencedRelation: "launch_schedule"
      referencedColumns: ["drink_id"]
    },{
      foreignKeyName: "recipes_market_id_fkey"
      columns: ["market_id"]
isOneToOne: false
      referencedRelation: "launch_schedule"
      referencedColumns: ["market_id"]
    },{
      foreignKeyName: "recipes_market_id_fkey"
      columns: ["market_id"]
isOneToOne: false
      referencedRelation: "markets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recipes_sugar_ingredient_id_fkey"
      columns: ["sugar_ingredient_id"]
isOneToOne: false
      referencedRelation: "drink_main_ingredients"
      referencedColumns: ["ingredient_id"]
    },{
      foreignKeyName: "recipes_sugar_ingredient_id_fkey"
      columns: ["sugar_ingredient_id"]
isOneToOne: false
      referencedRelation: "ingredients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recipes_sugar_unit_fkey"
      columns: ["sugar_unit"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "recipes_tea_ingredient_id_fkey"
      columns: ["tea_ingredient_id"]
isOneToOne: false
      referencedRelation: "drink_main_ingredients"
      referencedColumns: ["ingredient_id"]
    },{
      foreignKeyName: "recipes_tea_ingredient_id_fkey"
      columns: ["tea_ingredient_id"]
isOneToOne: false
      referencedRelation: "ingredients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recipes_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"sales_stats": {
                  Row: {
                    "created_at": string,"cups": number | null,"entered_by": string | null,"id": string,"launch_id": string,"note": string | null,"period_days": number,"share_basis": string | null,"share_pct": number | null,"source": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"cups"?: number | null,"entered_by"?: string | null,"id"?: string,"launch_id": string,"note"?: string | null,"period_days": number,"share_basis"?: string | null,"share_pct"?: number | null,"source"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"cups"?: number | null,"entered_by"?: string | null,"id"?: string,"launch_id"?: string,"note"?: string | null,"period_days"?: number,"share_basis"?: string | null,"share_pct"?: number | null,"source"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sales_stats_entered_by_fkey"
      columns: ["entered_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sales_stats_launch_id_fkey"
      columns: ["launch_id"]
isOneToOne: false
      referencedRelation: "launch_schedule"
      referencedColumns: ["launch_id"]
    },{
      foreignKeyName: "sales_stats_launch_id_fkey"
      columns: ["launch_id"]
isOneToOne: false
      referencedRelation: "launches"
      referencedColumns: ["id"]
    }
                  ]
                },"sections": {
                  Row: {
                    "brand_id": string,"created_at": string,"id": string,"is_shared": boolean,"name": string,"name_en": string | null,"slug": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"created_at"?: string,"id"?: string,"is_shared"?: boolean,"name": string,"name_en"?: string | null,"slug": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "brand_id"?: string,"created_at"?: string,"id"?: string,"is_shared"?: boolean,"name"?: string,"name_en"?: string | null,"slug"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sections_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sections_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "launch_schedule"
      referencedColumns: ["brand_id"]
    }
                  ]
                },"series": {
                  Row: {
                    "common_notes": string | null,"coupons": NonNullable<Json>,"cover_path": string | null,"created_at": string,"created_by": string | null,"delivery_listings": NonNullable<Json>,"id": string,"name": string,"name_en": string | null,"okr_year": number | null,"origin_note": string | null,"origin_type": Database["public"]['Enums']["origin_type"] | null,"owner_id": string | null,"sales_channels": (string)[],"sales_pitch": string | null,"sales_qa": NonNullable<Json>,"section_id": string,"serving_mode": string | null,"serving_options": string | null,"sort_order": number,"status": Database["public"]['Enums']["product_status"],"store_events": string | null,"store_types": (string)[],"theme_tag": string | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "common_notes"?: string | null,"coupons"?: NonNullable<Json>,"cover_path"?: string | null,"created_at"?: string,"created_by"?: string | null,"delivery_listings"?: NonNullable<Json>,"id"?: string,"name": string,"name_en"?: string | null,"okr_year"?: number | null,"origin_note"?: string | null,"origin_type"?: Database["public"]['Enums']["origin_type"] | null,"owner_id"?: string | null,"sales_channels"?: (string)[],"sales_pitch"?: string | null,"sales_qa"?: NonNullable<Json>,"section_id": string,"serving_mode"?: string | null,"serving_options"?: string | null,"sort_order"?: number,"status"?: Database["public"]['Enums']["product_status"],"store_events"?: string | null,"store_types"?: (string)[],"theme_tag"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "common_notes"?: string | null,"coupons"?: NonNullable<Json>,"cover_path"?: string | null,"created_at"?: string,"created_by"?: string | null,"delivery_listings"?: NonNullable<Json>,"id"?: string,"name"?: string,"name_en"?: string | null,"okr_year"?: number | null,"origin_note"?: string | null,"origin_type"?: Database["public"]['Enums']["origin_type"] | null,"owner_id"?: string | null,"sales_channels"?: (string)[],"sales_pitch"?: string | null,"sales_qa"?: NonNullable<Json>,"section_id"?: string,"serving_mode"?: string | null,"serving_options"?: string | null,"sort_order"?: number,"status"?: Database["public"]['Enums']["product_status"],"store_events"?: string | null,"store_types"?: (string)[],"theme_tag"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "series_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "series_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "series_section_id_fkey"
      columns: ["section_id"]
isOneToOne: false
      referencedRelation: "launch_schedule"
      referencedColumns: ["section_id"]
    },{
      foreignKeyName: "series_section_id_fkey"
      columns: ["section_id"]
isOneToOne: false
      referencedRelation: "sections"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "series_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"series_markets": {
                  Row: {
                    "created_at": string,"end_date": string | null,"market_id": string,"note": string | null,"series_id": string,"start_date": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"end_date"?: string | null,"market_id": string,"note"?: string | null,"series_id": string,"start_date"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"end_date"?: string | null,"market_id"?: string,"note"?: string | null,"series_id"?: string,"start_date"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "series_markets_market_id_fkey"
      columns: ["market_id"]
isOneToOne: false
      referencedRelation: "launch_schedule"
      referencedColumns: ["market_id"]
    },{
      foreignKeyName: "series_markets_market_id_fkey"
      columns: ["market_id"]
isOneToOne: false
      referencedRelation: "markets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "series_markets_series_id_fkey"
      columns: ["series_id"]
isOneToOne: false
      referencedRelation: "launch_schedule"
      referencedColumns: ["series_id"]
    },{
      foreignKeyName: "series_markets_series_id_fkey"
      columns: ["series_id"]
isOneToOne: false
      referencedRelation: "series"
      referencedColumns: ["id"]
    }
                  ]
                },"sweetness_levels": {
                  Row: {
                    "brand_id": string,"created_at": string,"id": string,"name": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"created_at"?: string,"id"?: string,"name": string,"sort_order"?: number
                  }
                  Update: {
                    "brand_id"?: string,"created_at"?: string,"id"?: string,"name"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "sweetness_levels_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sweetness_levels_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "launch_schedule"
      referencedColumns: ["brand_id"]
    }
                  ]
                },"units": {
                  Row: {
                    "code": string,"label": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"label": string,"sort_order"?: number
                  }
                  Update: {
                    "code"?: string,"label"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            "drink_main_ingredients": {
                  Row: {
                    "drink_id": string,"flavor": string | null,"ingredient_id": string,"ingredient_name": string,"origin": string | null,"process": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "recipes_drink_id_fkey"
      columns: ["drink_id"]
isOneToOne: false
      referencedRelation: "drinks"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recipes_drink_id_fkey"
      columns: ["drink_id"]
isOneToOne: false
      referencedRelation: "launch_schedule"
      referencedColumns: ["drink_id"]
    }
                  ]
                },"launch_schedule": {
                  Row: {
                    "brand_id": string,"brand_name": string,"brand_slug": string,"campaign": string | null,"cost": number | null,"cups_30": number | null,"cups_60": number | null,"currency": string | null,"drink_code": string | null,"drink_id": string,"drink_image_path": string | null,"drink_name": string,"end_date": string | null,"kind": Database["public"]['Enums']["launch_kind"],"launch_date": string | null,"launch_id": string,"launch_month": string | null,"margin_pct": number | null,"market_code": string,"market_id": string,"market_name": string,"price": number | null,"section_id": string,"section_name": string,"series_id": string,"series_name": string,"share_30": number | null,"share_60": number | null,"status": Database["public"]['Enums']["launch_status"],"stores_note": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "current_role_name":
{ Args: Record<PropertyKey, never>; Returns: Database["public"]['Enums']["app_role"]
                           },
"import_find_ingredient":
{ Args: { "p_brand_id": string,"p_name": string }; Returns: string
                           },
"import_new_products":
{ Args: { "p_brand": string,"p_data": Json,"p_dry_run"?: boolean }; Returns: Json
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_editor":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"save_prep_recipe":
{ Args: { "p_header": Json,"p_ingredient_id": string,"p_items": Json,"p_new_version"?: boolean }; Returns: string
                           },
"save_recipe":
{ Args: { "p_cup_size": Database["public"]['Enums']["cup_size"],"p_drink_id": string,"p_header": Json,"p_items": Json,"p_market_id"?: string,"p_new_version"?: boolean,"p_temp": Database["public"]['Enums']["serve_temp"] }; Returns: string
                           },
"set_series_market_windows":
{ Args: { "p_rows": Json,"p_series_id": string }; Returns: undefined
                           }
"set_series_markets":
{ Args: { "p_market_ids": (string)[],"p_series_id": string }; Returns: undefined
                           }
          }
          Enums: {
            "app_role": "viewer"|"editor"|"admin","asset_kind": "key_visual"|"photo"|"video"|"print"|"social"|"other","cup_size": "STD"|"M"|"L","launch_kind": "launch"|"export","launch_status": "planning"|"live"|"ended"|"cancelled","origin_type": "agent_request"|"competitor_hit"|"optimization"|"seasonal"|"other","product_status": "draft"|"developing"|"ready"|"live"|"archived","serve_temp": "any"|"ice"|"hot"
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
            "app_role": ["viewer", "editor", "admin"],"asset_kind": ["key_visual", "photo", "video", "print", "social", "other"],"cup_size": ["STD", "M", "L"],"launch_kind": ["launch", "export"],"launch_status": ["planning", "live", "ended", "cancelled"],"origin_type": ["agent_request", "competitor_hit", "optimization", "seasonal", "other"],"product_status": ["draft", "developing", "ready", "live", "archived"],"serve_temp": ["any", "ice", "hot"]
          }
        }
} as const
