import { MigrationInterface, QueryRunner } from 'typeorm'
import { requireIsolatedDatabase } from '../isolation'

export class InitialRelationalSchema1796300000000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    const existing = await runner.query(
      "SELECT tablename FROM pg_tables WHERE schemaname=current_schema() AND tablename <> 'migrations'",
    )
    if (existing.length) throw new Error('Initial migration requires an empty schema.')
    await runner.query(`
CREATE TABLE roles (
  id text PRIMARY KEY,
  code text NOT NULL,
  name text NOT NULL,
  CONSTRAINT uq_roles_1 UNIQUE (code),
  CONSTRAINT ck_roles_1 CHECK (code IN ('CUSTOMER', 'ADMIN', 'CSKH', 'WAREHOUSE', 'KITCHEN', 'PACKER'))
);

CREATE TABLE users (
  id text PRIMARY KEY,
  role_id text NOT NULL,
  email text NOT NULL,
  password_hash text NOT NULL,
  full_name text NOT NULL,
  phone text,
  status text NOT NULL,
  CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES roles(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT uq_users_1 UNIQUE (email),
  CONSTRAINT ck_users_1 CHECK (status IN ('ACTIVE', 'LOCKED', 'DEACTIVATED')),
  CONSTRAINT ck_users_2 CHECK (email = lower(trim(email)))
);

CREATE TABLE customer_profiles (
  id text PRIMARY KEY,
  user_id text NOT NULL,
  gender text,
  birth_date date,
  height_cm numeric,
  weight_kg numeric,
  activity_level text,
  goal text,
  CONSTRAINT fk_customer_profiles_user FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT uq_customer_profiles_1 UNIQUE (user_id),
  CONSTRAINT ck_customer_profiles_1 CHECK (gender IN ('MALE', 'FEMALE')),
  CONSTRAINT ck_customer_profiles_2 CHECK (height_cm >= 0),
  CONSTRAINT ck_customer_profiles_3 CHECK (weight_kg >= 0),
  CONSTRAINT ck_customer_profiles_4 CHECK (activity_level IN ('SEDENTARY', 'LIGHT', 'MODERATE', 'ACTIVE', 'VERY_ACTIVE')),
  CONSTRAINT ck_customer_profiles_5 CHECK (goal IN ('LOSE_WEIGHT', 'MAINTAIN', 'GAIN_MUSCLE'))
);

CREATE TABLE allergens (
  id text PRIMARY KEY,
  name text NOT NULL,
  CONSTRAINT uq_allergens_1 UNIQUE (name)
);

CREATE TABLE customer_allergies (
  id text PRIMARY KEY,
  customer_profile_id text NOT NULL,
  allergen_id text NOT NULL,
  CONSTRAINT fk_customer_allergies_customer_profile FOREIGN KEY (customer_profile_id) REFERENCES customer_profiles(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_customer_allergies_allergen FOREIGN KEY (allergen_id) REFERENCES allergens(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT uq_customer_allergies_1 UNIQUE (customer_profile_id, allergen_id)
);

CREATE TABLE packages (
  id text PRIMARY KEY,
  code text NOT NULL,
  name text NOT NULL,
  price numeric(12,0) NOT NULL,
  kcal_min numeric,
  kcal_max numeric,
  portion_factor numeric NOT NULL,
  status text NOT NULL,
  display_order integer NOT NULL,
  CONSTRAINT uq_packages_1 UNIQUE (code),
  CONSTRAINT ck_packages_1 CHECK (price >= 0),
  CONSTRAINT ck_packages_2 CHECK (kcal_min >= 0),
  CONSTRAINT ck_packages_3 CHECK (kcal_max >= 0),
  CONSTRAINT ck_packages_4 CHECK (portion_factor > 0),
  CONSTRAINT ck_packages_5 CHECK (status IN ('ACTIVE', 'INACTIVE')),
  CONSTRAINT ck_packages_6 CHECK (display_order >= 0)
);

CREATE TABLE package_meal_slots (
  id text PRIMARY KEY,
  package_id text NOT NULL,
  meal_slot text NOT NULL,
  dish_count integer NOT NULL,
  display_order integer NOT NULL,
  CONSTRAINT fk_package_meal_slots_package FOREIGN KEY (package_id) REFERENCES packages(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT uq_package_meal_slots_1 UNIQUE (package_id, meal_slot),
  CONSTRAINT ck_package_meal_slots_1 CHECK (meal_slot IN ('BREAKFAST', 'LUNCH', 'DINNER')),
  CONSTRAINT ck_package_meal_slots_2 CHECK (dish_count > 0),
  CONSTRAINT ck_package_meal_slots_3 CHECK (display_order >= 0)
);

CREATE TABLE dishes (
  id text PRIMARY KEY,
  name text NOT NULL,
  kcal numeric NOT NULL,
  protein_g numeric NOT NULL,
  carb_g numeric NOT NULL,
  fat_g numeric NOT NULL,
  shelf_life_days integer NOT NULL,
  is_active boolean NOT NULL,
  display_order integer NOT NULL,
  CONSTRAINT ck_dishes_1 CHECK (kcal >= 0),
  CONSTRAINT ck_dishes_2 CHECK (protein_g >= 0),
  CONSTRAINT ck_dishes_3 CHECK (carb_g >= 0),
  CONSTRAINT ck_dishes_4 CHECK (fat_g >= 0),
  CONSTRAINT ck_dishes_5 CHECK (shelf_life_days > 0),
  CONSTRAINT ck_dishes_6 CHECK (display_order >= 0)
);

CREATE TABLE dish_allergens (
  id text PRIMARY KEY,
  dish_id text NOT NULL,
  allergen_id text NOT NULL,
  CONSTRAINT fk_dish_allergens_dish FOREIGN KEY (dish_id) REFERENCES dishes(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_dish_allergens_allergen FOREIGN KEY (allergen_id) REFERENCES allergens(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT uq_dish_allergens_1 UNIQUE (dish_id, allergen_id)
);

CREATE TABLE ingredients (
  id text PRIMARY KEY,
  name text NOT NULL,
  unit text NOT NULL,
  category text NOT NULL DEFAULT 'FRESH',
  yield_rate numeric NOT NULL DEFAULT 1,
  purchase_pack_size numeric NOT NULL DEFAULT 1,
  safety_stock_qty numeric NOT NULL DEFAULT 0,
  CONSTRAINT uq_ingredients_1 UNIQUE (name),
  CONSTRAINT ck_ingredients_1 CHECK (category IN ('FRESH', 'DRY', 'PACKAGING')),
  CONSTRAINT ck_ingredients_2 CHECK (yield_rate > 0 AND yield_rate <= 1),
  CONSTRAINT ck_ingredients_3 CHECK (purchase_pack_size > 0),
  CONSTRAINT ck_ingredients_4 CHECK (safety_stock_qty >= 0)
);

CREATE TABLE recipe_items (
  id text PRIMARY KEY,
  dish_id text NOT NULL,
  ingredient_id text NOT NULL,
  qty_per_portion numeric NOT NULL,
  CONSTRAINT fk_recipe_items_dish FOREIGN KEY (dish_id) REFERENCES dishes(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_recipe_items_ingredient FOREIGN KEY (ingredient_id) REFERENCES ingredients(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT uq_recipe_items_1 UNIQUE (dish_id, ingredient_id),
  CONSTRAINT ck_recipe_items_1 CHECK (qty_per_portion > 0)
);

CREATE TABLE weekly_menus (
  id text PRIMARY KEY,
  week_start_date date NOT NULL,
  published_at timestamptz,
  week_label text NOT NULL,
  CONSTRAINT uq_weekly_menus_1 UNIQUE (week_start_date)
);

CREATE TABLE menu_items (
  id text PRIMARY KEY,
  weekly_menu_id text NOT NULL,
  menu_date date NOT NULL,
  meal_slot text NOT NULL,
  dish_id text NOT NULL,
  weekday_label text NOT NULL,
  CONSTRAINT fk_menu_items_weekly_menu FOREIGN KEY (weekly_menu_id) REFERENCES weekly_menus(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_menu_items_dish FOREIGN KEY (dish_id) REFERENCES dishes(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT uq_menu_items_1 UNIQUE (weekly_menu_id, menu_date, meal_slot, dish_id),
  CONSTRAINT ck_menu_items_1 CHECK (meal_slot IN ('BREAKFAST', 'LUNCH', 'DINNER'))
);

CREATE TABLE add_on_products (
  id text PRIMARY KEY,
  name text NOT NULL,
  price numeric(12,0) NOT NULL,
  is_active boolean NOT NULL,
  display_order integer NOT NULL,
  CONSTRAINT uq_add_on_products_1 UNIQUE (name),
  CONSTRAINT ck_add_on_products_1 CHECK (price >= 0),
  CONSTRAINT ck_add_on_products_2 CHECK (display_order >= 0)
);

CREATE TABLE delivery_zones (
  id text PRIMARY KEY,
  name text NOT NULL,
  district text NOT NULL,
  ward text,
  is_active boolean NOT NULL,
  delivery_fee numeric(12,0),
  CONSTRAINT ck_delivery_zones_1 CHECK (delivery_fee >= 0)
);

CREATE TABLE orders (
  id text PRIMARY KEY,
  order_code text NOT NULL,
  customer_profile_id text NOT NULL,
  package_id text NOT NULL,
  package_price numeric(12,0) NOT NULL,
  ship_to_name text NOT NULL,
  ship_to_phone text NOT NULL,
  ship_to_address text NOT NULL,
  delivery_zone_id text NOT NULL,
  custom_count integer NOT NULL,
  allergen_confirmed_at timestamptz,
  status text NOT NULL,
  placed_at timestamptz NOT NULL,
  confirmed_at timestamptz,
  rescheduled_at timestamptz,
  package_code text NOT NULL,
  package_name text NOT NULL,
  CONSTRAINT fk_orders_customer_profile FOREIGN KEY (customer_profile_id) REFERENCES customer_profiles(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_orders_package FOREIGN KEY (package_id) REFERENCES packages(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_orders_delivery_zone FOREIGN KEY (delivery_zone_id) REFERENCES delivery_zones(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT uq_orders_1 UNIQUE (order_code),
  CONSTRAINT ck_orders_1 CHECK (package_price >= 0),
  CONSTRAINT ck_orders_2 CHECK (custom_count BETWEEN 0 AND 3),
  CONSTRAINT ck_orders_3 CHECK (status IN ('PLACED', 'CONFIRMED', 'IN_FULFILLMENT', 'COMPLETED', 'CANCELLED'))
);

CREATE TABLE order_items (
  id text PRIMARY KEY,
  order_id text NOT NULL,
  day_sequence integer NOT NULL,
  meal_slot text NOT NULL,
  slot_index integer,
  item_type text NOT NULL,
  dish_id text,
  add_on_product_id text,
  quantity integer NOT NULL,
  unit_price numeric(12,0) NOT NULL,
  dish_name text,
  add_on_name text,
  position integer NOT NULL,
  CONSTRAINT fk_order_items_order FOREIGN KEY (order_id) REFERENCES orders(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_order_items_dish FOREIGN KEY (dish_id) REFERENCES dishes(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_order_items_add_on_product FOREIGN KEY (add_on_product_id) REFERENCES add_on_products(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT uq_order_items_1 UNIQUE (order_id, day_sequence, meal_slot, slot_index),
  CONSTRAINT ck_order_items_1 CHECK (day_sequence BETWEEN 1 AND 5),
  CONSTRAINT ck_order_items_2 CHECK (meal_slot IN ('BREAKFAST', 'LUNCH', 'DINNER')),
  CONSTRAINT ck_order_items_3 CHECK (slot_index > 0),
  CONSTRAINT ck_order_items_4 CHECK (item_type IN ('DISH', 'ADDON')),
  CONSTRAINT ck_order_items_5 CHECK (quantity > 0),
  CONSTRAINT ck_order_items_6 CHECK (unit_price >= 0),
  CONSTRAINT ck_order_items_7 CHECK (position >= 0),
  CONSTRAINT ck_order_items_8 CHECK ((item_type = 'DISH' AND dish_id IS NOT NULL AND slot_index IS NOT NULL AND quantity = 1 AND add_on_product_id IS NULL) OR (item_type = 'ADDON' AND add_on_product_id IS NOT NULL AND dish_id IS NULL AND slot_index IS NULL))
);

CREATE TABLE payments (
  id text PRIMARY KEY,
  order_id text NOT NULL,
  payos_order_code bigint NOT NULL,
  payment_link_id text,
  transaction_ref text,
  amount numeric(12,0) NOT NULL,
  status text NOT NULL,
  expires_at timestamptz NOT NULL,
  paid_at timestamptz,
  attempt integer NOT NULL DEFAULT 1,
  CONSTRAINT fk_payments_order FOREIGN KEY (order_id) REFERENCES orders(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT uq_payments_1 UNIQUE (payos_order_code),
  CONSTRAINT uq_payments_2 UNIQUE (transaction_ref),
  CONSTRAINT uq_payments_3 UNIQUE (order_id, attempt),
  CONSTRAINT ck_payments_1 CHECK (amount >= 0),
  CONSTRAINT ck_payments_2 CHECK (status IN ('UNPAID', 'PAID', 'EXPIRED', 'CANCELLED')),
  CONSTRAINT ck_payments_3 CHECK (attempt > 0)
);

CREATE UNIQUE INDEX uq_payments_active_1 ON payments (order_id) WHERE status IN ('UNPAID','PAID');

CREATE TABLE delivery_day_plans (
  id text PRIMARY KEY,
  delivery_date date NOT NULL,
  cutoff_at timestamptz NOT NULL,
  total_deliveries integer NOT NULL,
  total_meals integer NOT NULL,
  status text NOT NULL,
  locked_at timestamptz,
  CONSTRAINT uq_delivery_day_plans_1 UNIQUE (delivery_date),
  CONSTRAINT ck_delivery_day_plans_1 CHECK (total_deliveries >= 0),
  CONSTRAINT ck_delivery_day_plans_2 CHECK (total_meals >= 0),
  CONSTRAINT ck_delivery_day_plans_3 CHECK (status IN ('OPEN', 'LOCKED', 'CLOSED'))
);

CREATE TABLE delivery_day_plan_materials (
  id text PRIMARY KEY,
  delivery_day_plan_id text NOT NULL,
  ingredient_id text NOT NULL,
  net_qty numeric NOT NULL,
  gross_qty numeric NOT NULL,
  to_buy_qty numeric NOT NULL,
  available_stock_qty numeric NOT NULL,
  incoming_qty numeric NOT NULL,
  yield_rate numeric NOT NULL,
  CONSTRAINT fk_delivery_day_plan_materials_delivery_day_plan FOREIGN KEY (delivery_day_plan_id) REFERENCES delivery_day_plans(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_delivery_day_plan_materials_ingredient FOREIGN KEY (ingredient_id) REFERENCES ingredients(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT uq_delivery_day_plan_materials_1 UNIQUE (delivery_day_plan_id, ingredient_id),
  CONSTRAINT ck_delivery_day_plan_materials_1 CHECK (net_qty >= 0),
  CONSTRAINT ck_delivery_day_plan_materials_2 CHECK (gross_qty >= 0),
  CONSTRAINT ck_delivery_day_plan_materials_3 CHECK (to_buy_qty >= 0),
  CONSTRAINT ck_delivery_day_plan_materials_4 CHECK (available_stock_qty >= 0),
  CONSTRAINT ck_delivery_day_plan_materials_5 CHECK (incoming_qty >= 0),
  CONSTRAINT ck_delivery_day_plan_materials_6 CHECK (yield_rate > 0 AND yield_rate <= 1)
);

CREATE TABLE suppliers (
  id text PRIMARY KEY,
  name text NOT NULL,
  email text,
  phone text,
  address text,
  is_paused boolean NOT NULL DEFAULT false
);

CREATE TABLE purchase_orders (
  id text PRIMARY KEY,
  po_code text NOT NULL,
  supplier_id text NOT NULL,
  delivery_day_plan_id text,
  approved_by_user_id text,
  po_type text NOT NULL,
  status text NOT NULL,
  expected_date date,
  sent_at timestamptz,
  shortage_resolution text,
  CONSTRAINT fk_purchase_orders_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_purchase_orders_delivery_day_plan FOREIGN KEY (delivery_day_plan_id) REFERENCES delivery_day_plans(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_purchase_orders_approved_by_user FOREIGN KEY (approved_by_user_id) REFERENCES users(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT uq_purchase_orders_1 UNIQUE (po_code),
  CONSTRAINT ck_purchase_orders_1 CHECK (po_type IN ('FRESH', 'DRY_PACKAGING')),
  CONSTRAINT ck_purchase_orders_2 CHECK (status IN ('DRAFT', 'APPROVED', 'SENT', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED')),
  CONSTRAINT ck_purchase_orders_3 CHECK (shortage_resolution IN ('EMERGENCY_PO', 'SHORTAGE_P6'))
);

CREATE TABLE purchase_order_items (
  id text PRIMARY KEY,
  purchase_order_id text NOT NULL,
  ingredient_id text NOT NULL,
  ordered_qty numeric NOT NULL,
  unit_price numeric(12,0),
  default_lot_code text NOT NULL,
  default_expiry_date date NOT NULL,
  CONSTRAINT fk_purchase_order_items_purchase_order FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_purchase_order_items_ingredient FOREIGN KEY (ingredient_id) REFERENCES ingredients(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT ck_purchase_order_items_1 CHECK (ordered_qty > 0),
  CONSTRAINT ck_purchase_order_items_2 CHECK (unit_price >= 0)
);

CREATE TABLE inventory_lots (
  id text PRIMARY KEY,
  ingredient_id text NOT NULL,
  purchase_order_item_id text,
  lot_code text NOT NULL,
  received_qty numeric NOT NULL,
  quantity_on_hand numeric NOT NULL,
  received_at timestamptz NOT NULL,
  expiry_date date NOT NULL,
  CONSTRAINT fk_inventory_lots_ingredient FOREIGN KEY (ingredient_id) REFERENCES ingredients(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_inventory_lots_purchase_order_item FOREIGN KEY (purchase_order_item_id) REFERENCES purchase_order_items(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT uq_inventory_lots_1 UNIQUE (ingredient_id, lot_code),
  CONSTRAINT ck_inventory_lots_1 CHECK (received_qty > 0),
  CONSTRAINT ck_inventory_lots_2 CHECK (quantity_on_hand >= 0),
  CONSTRAINT ck_inventory_lots_3 CHECK (quantity_on_hand <= received_qty)
);

CREATE TABLE stock_reservations (
  id text PRIMARY KEY,
  delivery_day_plan_id text NOT NULL,
  inventory_lot_id text NOT NULL,
  reserved_qty numeric NOT NULL,
  released_at timestamptz,
  CONSTRAINT fk_stock_reservations_delivery_day_plan FOREIGN KEY (delivery_day_plan_id) REFERENCES delivery_day_plans(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_stock_reservations_inventory_lot FOREIGN KEY (inventory_lot_id) REFERENCES inventory_lots(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT uq_stock_reservations_1 UNIQUE (delivery_day_plan_id, inventory_lot_id),
  CONSTRAINT ck_stock_reservations_1 CHECK (reserved_qty >= 0)
);

CREATE TABLE production_batches (
  id text PRIMARY KEY,
  delivery_day_plan_id text NOT NULL,
  dish_id text NOT NULL,
  portion_factor numeric NOT NULL,
  planned_portions integer NOT NULL,
  status text NOT NULL,
  core_temp_c numeric,
  qc_note text,
  cooked_at timestamptz,
  expiry_date date,
  meal_slot text NOT NULL,
  dish_name text NOT NULL,
  kcal numeric NOT NULL,
  protein_g numeric NOT NULL,
  carb_g numeric NOT NULL,
  fat_g numeric NOT NULL,
  shelf_life_days integer NOT NULL,
  CONSTRAINT fk_production_batches_delivery_day_plan FOREIGN KEY (delivery_day_plan_id) REFERENCES delivery_day_plans(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_production_batches_dish FOREIGN KEY (dish_id) REFERENCES dishes(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT uq_production_batches_1 UNIQUE (delivery_day_plan_id, dish_id, portion_factor, meal_slot),
  CONSTRAINT ck_production_batches_1 CHECK (portion_factor > 0),
  CONSTRAINT ck_production_batches_2 CHECK (planned_portions > 0),
  CONSTRAINT ck_production_batches_3 CHECK (status IN ('PLANNED', 'IN_PROGRESS', 'QC_PASSED', 'PORTIONED')),
  CONSTRAINT ck_production_batches_4 CHECK (meal_slot IN ('BREAKFAST', 'LUNCH', 'DINNER')),
  CONSTRAINT ck_production_batches_5 CHECK (kcal >= 0),
  CONSTRAINT ck_production_batches_6 CHECK (protein_g >= 0),
  CONSTRAINT ck_production_batches_7 CHECK (carb_g >= 0),
  CONSTRAINT ck_production_batches_8 CHECK (fat_g >= 0),
  CONSTRAINT ck_production_batches_9 CHECK (shelf_life_days > 0)
);

CREATE TABLE batch_material_lots (
  id text PRIMARY KEY,
  production_batch_id text NOT NULL,
  inventory_lot_id text NOT NULL,
  used_qty numeric NOT NULL,
  CONSTRAINT fk_batch_material_lots_production_batch FOREIGN KEY (production_batch_id) REFERENCES production_batches(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_batch_material_lots_inventory_lot FOREIGN KEY (inventory_lot_id) REFERENCES inventory_lots(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT uq_batch_material_lots_1 UNIQUE (production_batch_id, inventory_lot_id),
  CONSTRAINT ck_batch_material_lots_1 CHECK (used_qty > 0)
);

CREATE TABLE cold_storage_slots (
  id text PRIMARY KEY,
  code text NOT NULL,
  delivery_zone_id text NOT NULL,
  capacity_bags integer NOT NULL,
  delivery_day_plan_id text NOT NULL,
  CONSTRAINT fk_cold_storage_slots_delivery_zone FOREIGN KEY (delivery_zone_id) REFERENCES delivery_zones(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_cold_storage_slots_delivery_day_plan FOREIGN KEY (delivery_day_plan_id) REFERENCES delivery_day_plans(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT uq_cold_storage_slots_1 UNIQUE (delivery_day_plan_id, code),
  CONSTRAINT ck_cold_storage_slots_1 CHECK (capacity_bags >= 0)
);

CREATE TABLE carriers (
  id text PRIMARY KEY,
  code text NOT NULL,
  name text NOT NULL,
  is_active boolean NOT NULL,
  CONSTRAINT uq_carriers_1 UNIQUE (code)
);

CREATE TABLE system_settings (
  id text PRIMARY KEY,
  setting_key text NOT NULL,
  setting_value text NOT NULL,
  description text NOT NULL,
  CONSTRAINT uq_system_settings_1 UNIQUE (setting_key)
);

CREATE TABLE notification_outbox (
  id text PRIMARY KEY,
  type text NOT NULL,
  recipient_email text NOT NULL,
  payload jsonb NOT NULL,
  status text NOT NULL DEFAULT 'PENDING',
  retry_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  CONSTRAINT ck_notification_outbox_1 CHECK (retry_count >= 0),
  CONSTRAINT ck_notification_outbox_status CHECK (status IN ('PENDING','SENT','FAILED'))
);

CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  account_id text NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT (now() + make_interval(days => 7)),
  CONSTRAINT fk_sessions_account FOREIGN KEY (account_id) REFERENCES users(id) ON UPDATE CASCADE ON DELETE CASCADE
);

CREATE TABLE password_resets (
  account_id text PRIMARY KEY,
  token_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_password_resets_account FOREIGN KEY (account_id) REFERENCES users(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT uq_password_resets_1 UNIQUE (token_hash)
);

CREATE TABLE survey_results (
  customer_profile_id text PRIMARY KEY,
  result jsonb NOT NULL,
  CONSTRAINT fk_survey_results_customer_profile FOREIGN KEY (customer_profile_id) REFERENCES customer_profiles(id) ON UPDATE CASCADE ON DELETE CASCADE
);

CREATE TABLE consultations (
  id text PRIMARY KEY,
  user_id text NOT NULL,
  ticket_code text NOT NULL,
  topic text NOT NULL,
  question text NOT NULL,
  status text NOT NULL,
  reply text,
  created_at timestamptz NOT NULL,
  replied_at timestamptz,
  CONSTRAINT fk_consultations_user FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT uq_consultations_1 UNIQUE (ticket_code),
  CONSTRAINT ck_consultations_1 CHECK (status IN ('OPEN', 'ANSWERED'))
);

CREATE TABLE customer_addresses (
  id text PRIMARY KEY,
  customer_profile_id text NOT NULL,
  delivery_zone_id text NOT NULL,
  recipient_name text NOT NULL,
  phone text NOT NULL,
  address_line text NOT NULL,
  is_default boolean NOT NULL,
  display_order integer NOT NULL,
  CONSTRAINT fk_customer_addresses_customer_profile FOREIGN KEY (customer_profile_id) REFERENCES customer_profiles(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_customer_addresses_delivery_zone FOREIGN KEY (delivery_zone_id) REFERENCES delivery_zones(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT ck_customer_addresses_1 CHECK (display_order >= 0)
);

CREATE UNIQUE INDEX uq_customer_addresses_active_1 ON customer_addresses (customer_profile_id) WHERE is_default;

CREATE TABLE order_deliveries (
  id text PRIMARY KEY,
  order_id text NOT NULL,
  delivery_day_plan_id text,
  delivery_code text NOT NULL,
  day_sequence integer NOT NULL,
  delivery_date date NOT NULL,
  original_delivery_date date NOT NULL,
  delivery_fee numeric(12,0) NOT NULL,
  status text NOT NULL,
  CONSTRAINT fk_order_deliveries_order FOREIGN KEY (order_id) REFERENCES orders(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_order_deliveries_delivery_day_plan FOREIGN KEY (delivery_day_plan_id) REFERENCES delivery_day_plans(id) ON UPDATE CASCADE ON DELETE RESTRICT DEFERRABLE INITIALLY DEFERRED,
  CONSTRAINT uq_order_deliveries_1 UNIQUE (delivery_code),
  CONSTRAINT uq_order_deliveries_2 UNIQUE (order_id, day_sequence),
  CONSTRAINT ck_order_deliveries_1 CHECK (day_sequence BETWEEN 1 AND 5),
  CONSTRAINT ck_order_deliveries_2 CHECK (delivery_fee >= 0),
  CONSTRAINT ck_order_deliveries_3 CHECK (status IN ('SCHEDULED', 'PLANNED', 'IN_PRODUCTION', 'PACKED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'FAILED', 'CANCELLED'))
);

CREATE TABLE stock_movements (
  id text PRIMARY KEY,
  inventory_lot_id text NOT NULL,
  production_batch_id text,
  created_by_user_id text,
  reason text NOT NULL,
  qty numeric NOT NULL,
  moved_at timestamptz NOT NULL,
  CONSTRAINT fk_stock_movements_inventory_lot FOREIGN KEY (inventory_lot_id) REFERENCES inventory_lots(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_stock_movements_production_batch FOREIGN KEY (production_batch_id) REFERENCES production_batches(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_stock_movements_created_by_user FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT ck_stock_movements_1 CHECK (reason IN ('RECEIPT', 'ISSUE_TO_KITCHEN', 'DISCARD_EXPIRED', 'DISCARD_DAMAGED')),
  CONSTRAINT ck_stock_movements_2 CHECK (qty > 0)
);

CREATE TABLE order_packings (
  id text PRIMARY KEY,
  order_delivery_id text NOT NULL,
  packed_by_user_id text,
  cold_storage_slot_id text,
  packed_at timestamptz,
  CONSTRAINT fk_order_packings_order_delivery FOREIGN KEY (order_delivery_id) REFERENCES order_deliveries(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_order_packings_packed_by_user FOREIGN KEY (packed_by_user_id) REFERENCES users(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_order_packings_cold_storage_slot FOREIGN KEY (cold_storage_slot_id) REFERENCES cold_storage_slots(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT uq_order_packings_1 UNIQUE (order_delivery_id)
);

CREATE TABLE order_packing_items (
  id text PRIMARY KEY,
  order_packing_id text NOT NULL,
  order_item_id text NOT NULL,
  is_checked boolean NOT NULL DEFAULT false,
  is_missing boolean NOT NULL DEFAULT false,
  CONSTRAINT fk_order_packing_items_order_packing FOREIGN KEY (order_packing_id) REFERENCES order_packings(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_order_packing_items_order_item FOREIGN KEY (order_item_id) REFERENCES order_items(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT uq_order_packing_items_1 UNIQUE (order_packing_id, order_item_id),
  CONSTRAINT ck_order_packing_items_1 CHECK (NOT (is_checked AND is_missing))
);

CREATE TABLE shipments (
  id text PRIMARY KEY,
  order_delivery_id text NOT NULL,
  carrier_id text NOT NULL,
  tracking_code text NOT NULL,
  fee numeric(12,0) NOT NULL DEFAULT 0,
  is_simulated boolean NOT NULL DEFAULT true,
  is_active boolean DEFAULT true,
  status text NOT NULL,
  booked_at timestamptz NOT NULL DEFAULT now(),
  rebooked_from_tracking_code text,
  api_retry_count integer NOT NULL DEFAULT 0,
  api_last_error text,
  CONSTRAINT fk_shipments_order_delivery FOREIGN KEY (order_delivery_id) REFERENCES order_deliveries(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_shipments_carrier FOREIGN KEY (carrier_id) REFERENCES carriers(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT uq_shipments_1 UNIQUE (tracking_code),
  CONSTRAINT uq_shipments_2 UNIQUE (order_delivery_id, is_active),
  CONSTRAINT ck_shipments_1 CHECK (fee >= 0),
  CONSTRAINT ck_shipments_2 CHECK (status IN ('BOOKED', 'ASSIGNING', 'ACCEPTED', 'IN_TRANSIT', 'DELIVERED', 'FAILED', 'CANCELLED')),
  CONSTRAINT ck_shipments_3 CHECK (api_retry_count >= 0),
  CONSTRAINT ck_shipments_4 CHECK (is_active IS DISTINCT FROM false)
);

CREATE TABLE shipment_events (
  id text PRIMARY KEY,
  shipment_id text NOT NULL,
  external_event_id text NOT NULL,
  status text NOT NULL,
  raw_payload text NOT NULL,
  occurred_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL,
  CONSTRAINT fk_shipment_events_shipment FOREIGN KEY (shipment_id) REFERENCES shipments(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT uq_shipment_events_1 UNIQUE (shipment_id, external_event_id)
);

CREATE TABLE support_cases (
  id text PRIMARY KEY,
  order_id text NOT NULL,
  order_delivery_id text,
  case_type text NOT NULL,
  reason_code text,
  status text NOT NULL,
  description text NOT NULL,
  image_url text,
  refund_bank_bin text,
  refund_account_no text,
  refund_account_name text,
  handled_by_user_id text,
  created_at timestamptz NOT NULL,
  resolved_at timestamptz,
  case_code text NOT NULL,
  estimated_refund_amount numeric(12,0) NOT NULL,
  CONSTRAINT fk_support_cases_order FOREIGN KEY (order_id) REFERENCES orders(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_support_cases_order_delivery FOREIGN KEY (order_delivery_id) REFERENCES order_deliveries(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_support_cases_handled_by_user FOREIGN KEY (handled_by_user_id) REFERENCES users(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT uq_support_cases_1 UNIQUE (case_code),
  CONSTRAINT ck_support_cases_1 CHECK (case_type IN ('COMPLAINT', 'DELIVERY_FAILED', 'SHORTAGE', 'CANCEL_ADJUST')),
  CONSTRAINT ck_support_cases_2 CHECK (status IN ('OPEN', 'REJECTED', 'RESOLVED')),
  CONSTRAINT ck_support_cases_3 CHECK (estimated_refund_amount >= 0),
  CONSTRAINT ck_support_cases_4 CHECK ((case_type = 'COMPLAINT' AND reason_code IS NOT NULL AND reason_code IN ('MISSING_ITEM','WRONG_ITEM','DAMAGED','QUALITY','OTHER')) OR (case_type = 'SHORTAGE' AND reason_code IS NULL) OR (case_type = 'DELIVERY_FAILED' AND (reason_code IS NULL OR reason_code IN ('CUSTOMER_ABSENT','CARRIER_FAULT','KITCHEN_FAULT'))) OR (case_type = 'CANCEL_ADJUST' AND reason_code IN ('CANCEL_ORDER','RESCHEDULE')))
);

CREATE UNIQUE INDEX uq_support_cases_active_1 ON support_cases (order_delivery_id) WHERE case_type = 'COMPLAINT' AND status = 'OPEN';

CREATE TABLE refunds (
  id text PRIMARY KEY,
  support_case_id text NOT NULL,
  payment_id text NOT NULL,
  refund_code text NOT NULL,
  amount numeric(12,0) NOT NULL,
  bank_bin text NOT NULL,
  account_no text NOT NULL,
  account_name text NOT NULL,
  payos_payout_id text,
  status text NOT NULL,
  failure_reason text,
  approved_by_user_id text,
  created_at timestamptz NOT NULL,
  approved_at timestamptz,
  refunded_at timestamptz,
  CONSTRAINT fk_refunds_support_case FOREIGN KEY (support_case_id) REFERENCES support_cases(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_refunds_payment FOREIGN KEY (payment_id) REFERENCES payments(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_refunds_approved_by_user FOREIGN KEY (approved_by_user_id) REFERENCES users(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT uq_refunds_1 UNIQUE (refund_code),
  CONSTRAINT ck_refunds_1 CHECK (amount > 0),
  CONSTRAINT ck_refunds_2 CHECK (status IN ('PENDING', 'PROCESSING', 'SUCCEEDED', 'FAILED', 'CANCELLED'))
);

CREATE UNIQUE INDEX uq_refunds_active_1 ON refunds (support_case_id) WHERE status IN ('PENDING','PROCESSING');

CREATE TABLE reviews (
  id text PRIMARY KEY,
  order_delivery_id text NOT NULL,
  customer_profile_id text NOT NULL,
  rating integer NOT NULL,
  comment text,
  created_at timestamptz NOT NULL,
  CONSTRAINT fk_reviews_order_delivery FOREIGN KEY (order_delivery_id) REFERENCES order_deliveries(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_reviews_customer_profile FOREIGN KEY (customer_profile_id) REFERENCES customer_profiles(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT uq_reviews_1 UNIQUE (order_delivery_id),
  CONSTRAINT ck_reviews_1 CHECK (rating BETWEEN 1 AND 5)
);

CREATE TABLE support_case_items (
  id text PRIMARY KEY,
  support_case_id text NOT NULL,
  order_item_id text NOT NULL,
  quantity integer NOT NULL,
  CONSTRAINT fk_support_case_items_support_case FOREIGN KEY (support_case_id) REFERENCES support_cases(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_support_case_items_order_item FOREIGN KEY (order_item_id) REFERENCES order_items(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT uq_support_case_items_1 UNIQUE (support_case_id, order_item_id),
  CONSTRAINT ck_support_case_items_1 CHECK (quantity > 0)
);

CREATE TABLE incoming_stock_allocations (
  id text PRIMARY KEY,
  delivery_day_plan_id text NOT NULL,
  purchase_order_item_id text NOT NULL,
  outstanding_qty numeric NOT NULL,
  CONSTRAINT fk_incoming_plan FOREIGN KEY (delivery_day_plan_id) REFERENCES delivery_day_plans(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_incoming_po_item FOREIGN KEY (purchase_order_item_id) REFERENCES purchase_order_items(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT uq_incoming_plan_item UNIQUE (delivery_day_plan_id, purchase_order_item_id),
  CONSTRAINT ck_incoming_quantity CHECK (outstanding_qty >= 0)
);

-- These paths cross two or more FKs. Enforce ownership even for direct SQL writers.
CREATE FUNCTION verify_workflow_owner() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE valid boolean;
BEGIN
  CASE TG_TABLE_NAME
  WHEN 'support_cases' THEN
    valid := NEW.order_delivery_id IS NULL OR EXISTS (
      SELECT 1 FROM order_deliveries WHERE id=NEW.order_delivery_id AND order_id=NEW.order_id);
  WHEN 'support_case_items' THEN
    SELECT EXISTS (SELECT 1 FROM support_cases c JOIN order_items i ON i.order_id=c.order_id
      LEFT JOIN order_deliveries d ON d.id=c.order_delivery_id
      WHERE c.id=NEW.support_case_id AND i.id=NEW.order_item_id
        AND (d.id IS NULL OR i.day_sequence=d.day_sequence)) INTO valid;
  WHEN 'refunds' THEN
    SELECT EXISTS (SELECT 1 FROM payments p JOIN support_cases c ON c.order_id=p.order_id
      WHERE p.id=NEW.payment_id AND c.id=NEW.support_case_id AND
      (NEW.status='CANCELLED' OR coalesce(c.reason_code,'') NOT IN ('CUSTOMER_ABSENT','RESCHEDULE'))) INTO valid;
    IF valid AND NEW.status IN ('PROCESSING','SUCCEEDED') THEN
      PERFORM 1 FROM payments WHERE id=NEW.payment_id FOR UPDATE;
      SELECT NEW.approved_by_user_id IS NOT NULL AND NEW.bank_bin <> '' AND NEW.account_no <> '' AND NEW.account_name <> ''
        AND NEW.amount + coalesce((SELECT sum(amount) FROM refunds WHERE payment_id=NEW.payment_id
          AND id<>NEW.id AND status IN ('PROCESSING','SUCCEEDED')),0) <= amount
        INTO valid FROM payments WHERE id=NEW.payment_id;
    END IF;
  WHEN 'reviews' THEN
    SELECT EXISTS (SELECT 1 FROM order_deliveries d JOIN orders o ON o.id=d.order_id
      WHERE d.id=NEW.order_delivery_id AND o.customer_profile_id=NEW.customer_profile_id) INTO valid;
  WHEN 'inventory_lots' THEN
    valid := NEW.purchase_order_item_id IS NULL OR EXISTS (SELECT 1 FROM purchase_order_items
      WHERE id=NEW.purchase_order_item_id AND ingredient_id=NEW.ingredient_id);
  WHEN 'order_packing_items' THEN
    SELECT EXISTS (SELECT 1 FROM order_packings p JOIN order_deliveries d ON d.id=p.order_delivery_id
      JOIN order_items i ON i.order_id=d.order_id AND i.day_sequence=d.day_sequence
      WHERE p.id=NEW.order_packing_id AND i.id=NEW.order_item_id) INTO valid;
  END CASE;
  IF NOT valid THEN RAISE EXCEPTION 'Inconsistent workflow ownership or amount in %', TG_TABLE_NAME USING ERRCODE='23514'; END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER validate_support_cases BEFORE INSERT OR UPDATE ON support_cases
  FOR EACH ROW EXECUTE FUNCTION verify_workflow_owner();

CREATE TRIGGER validate_support_case_items BEFORE INSERT OR UPDATE ON support_case_items
  FOR EACH ROW EXECUTE FUNCTION verify_workflow_owner();

CREATE TRIGGER validate_refunds BEFORE INSERT OR UPDATE ON refunds
  FOR EACH ROW EXECUTE FUNCTION verify_workflow_owner();

CREATE TRIGGER validate_reviews BEFORE INSERT OR UPDATE ON reviews
  FOR EACH ROW EXECUTE FUNCTION verify_workflow_owner();

CREATE TRIGGER validate_inventory_lots BEFORE INSERT OR UPDATE ON inventory_lots
  FOR EACH ROW EXECUTE FUNCTION verify_workflow_owner();

CREATE TRIGGER validate_order_packing_items BEFORE INSERT OR UPDATE ON order_packing_items
  FOR EACH ROW EXECUTE FUNCTION verify_workflow_owner();

CREATE FUNCTION verify_five_deliveries() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE parent_id text;
BEGIN
  IF TG_TABLE_NAME='orders' THEN parent_id := NEW.id;
  ELSIF TG_OP='DELETE' THEN parent_id := OLD.order_id;
  ELSE parent_id := NEW.order_id;
  END IF;
  IF TG_OP='UPDATE' AND TG_TABLE_NAME='order_deliveries' THEN
    IF OLD.order_id<>NEW.order_id AND EXISTS (SELECT 1 FROM orders WHERE id=OLD.order_id) AND
        (SELECT count(*) FROM order_deliveries WHERE order_id=OLD.order_id)<>5 THEN
      RAISE EXCEPTION 'Original order requires five delivery days' USING ERRCODE='23514';
    END IF;
  END IF;
  IF EXISTS (SELECT 1 FROM orders WHERE id=parent_id) AND
      (SELECT count(*) FROM order_deliveries WHERE order_id=parent_id) <> 5 THEN
    RAISE EXCEPTION 'Order requires five delivery days' USING ERRCODE='23514';
  END IF;
  RETURN NULL;
END $$;

CREATE CONSTRAINT TRIGGER order_requires_deliveries AFTER INSERT ON orders
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION verify_five_deliveries();
CREATE CONSTRAINT TRIGGER validate_delivery_count AFTER INSERT OR DELETE OR UPDATE OF order_id ON order_deliveries
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION verify_five_deliveries();
`)
  }

  async down(runner: QueryRunner) {
    await requireIsolatedDatabase(runner.manager)
    await runner.query(`DROP TABLE incoming_stock_allocations, support_case_items,
      reviews,
      refunds,
      support_cases,
      shipment_events,
      shipments,
      order_packing_items,
      order_packings,
      stock_movements,
      order_deliveries,
      customer_addresses,
      consultations,
      survey_results,
      password_resets,
      sessions,
      notification_outbox,
      system_settings,
      carriers,
      cold_storage_slots,
      batch_material_lots,
      production_batches,
      stock_reservations,
      inventory_lots,
      purchase_order_items,
      purchase_orders,
      suppliers,
      delivery_day_plan_materials,
      delivery_day_plans,
      payments,
      order_items,
      orders,
      delivery_zones,
      add_on_products,
      menu_items,
      weekly_menus,
      recipe_items,
      ingredients,
      dish_allergens,
      dishes,
      package_meal_slots,
      packages,
      customer_allergies,
      allergens,
      customer_profiles,
      users,
      roles`)
    await runner.query('DROP FUNCTION verify_five_deliveries(), verify_workflow_owner()')
  }
}
