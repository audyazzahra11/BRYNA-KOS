CREATE TABLE "room_types" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "room_types_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"heading" text NOT NULL,
	"subheading" text NOT NULL,
	"annual_price" bigint NOT NULL,
	"price_display" text NOT NULL,
	"period" text NOT NULL,
	"total_rooms" integer NOT NULL,
	"status_label" text,
	"cta_label" text NOT NULL,
	"facilities" jsonb NOT NULL,
	"photos" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "room_types_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "room_types" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "rooms" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "rooms_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"room_type_id" bigint NOT NULL,
	"room_number" text NOT NULL,
	"floor" integer NOT NULL,
	"status" text DEFAULT 'occupied' NOT NULL,
	"notes" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rooms_room_number_unique" UNIQUE("room_number"),
	CONSTRAINT "rooms_status_check" CHECK ("rooms"."status" in ('available', 'occupied', 'maintenance'))
);
--> statement-breakpoint
ALTER TABLE "rooms" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_room_type_id_room_types_id_fk" FOREIGN KEY ("room_type_id") REFERENCES "public"."room_types"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "rooms_room_type_id_idx" ON "rooms" USING btree ("room_type_id");--> statement-breakpoint
CREATE INDEX "rooms_status_idx" ON "rooms" USING btree ("status");--> statement-breakpoint
CREATE POLICY "room_types_public_read" ON "room_types" AS PERMISSIVE FOR SELECT TO "anon", "authenticated" USING (true);--> statement-breakpoint
CREATE POLICY "rooms_public_read" ON "rooms" AS PERMISSIVE FOR SELECT TO "anon", "authenticated" USING (true);