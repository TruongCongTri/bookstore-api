CREATE TABLE "things" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"name" text NOT NULL,
	"stock" integer NOT NULL,
	"price_minor" bigint NOT NULL,
	"currency" char(3) NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "things_name_unique" UNIQUE("name"),
	CONSTRAINT "things_stock_not_negative" CHECK ("things"."stock" >= 0)
);
