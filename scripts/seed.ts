import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { sql } from "drizzle-orm";
import { getDb, closeDb } from "../src/db/index.js";
import { restaurants, dishes } from "../src/db/schema.js";

const DATA_DIR = path.resolve("data/raw/twiggy_genie_v1");

const RestaurantSeedSchema = z.object({
  id: z.string().regex(/^R\d{3}$/),
  name: z.string().min(1),
  city: z.string().min(1),
  cuisine: z.string().min(1),
  description: z.string(),
  lat: z.number(),
  lng: z.number(),
  rating: z.number().min(0).max(5),
  open_hours: z.string().regex(/^\d{2}:\d{2}-\d{2}:\d{2}$/),
  is_open: z.boolean(),
  price_band: z.number().int().min(1).max(4),
});

const DishSeedSchema = z.object({
  id: z.string().regex(/^D\d{4}$/),
  restaurant_id: z.string().regex(/^R\d{3}$/),
  name: z.string().min(1),
  veg_type: z.enum(["veg", "egg", "nonveg"]),
  jain_friendly: z.boolean(),
  spice_level: z.number().int().min(0).max(5),
  allergens: z.array(z.string()),
  price: z.number().int().positive(),
  prep_minutes: z.number().int().positive(),
  rating: z.number().min(0).max(5),
});

export async function seedDatabase() {
  const db = getDb();
  const restaurantsRaw = JSON.parse(
    fs.readFileSync(path.join(DATA_DIR, "restaurants.json"), "utf8")
  );
  const dishesRaw = JSON.parse(
    fs.readFileSync(path.join(DATA_DIR, "dishes.json"), "utf8")
  );

  const parsedRestaurants = z.array(RestaurantSeedSchema).parse(restaurantsRaw);
  const parsedDishes = z.array(DishSeedSchema).parse(dishesRaw);

  await db
    .insert(restaurants)
    .values(
      parsedRestaurants.map((r) => ({
        id: r.id,
        name: r.name,
        city: r.city,
        cuisine: r.cuisine,
        description: r.description,
        lat: r.lat,
        lng: r.lng,
        rating: r.rating,
        openHours: r.open_hours,
        isOpen: r.is_open,
        priceBand: r.price_band,
      }))
    )
    .onConflictDoUpdate({
      target: restaurants.id,
      set: {
        name: sql`excluded.name`,
        city: sql`excluded.city`,
        cuisine: sql`excluded.cuisine`,
        description: sql`excluded.description`,
        lat: sql`excluded.lat`,
        lng: sql`excluded.lng`,
        rating: sql`excluded.rating`,
        openHours: sql`excluded.open_hours`,
        isOpen: sql`excluded.is_open`,
        priceBand: sql`excluded.price_band`,
      },
    });

  // Batch dish upserts in chunks of 500
  const chunkSize = 500;
  for (let i = 0; i < parsedDishes.length; i += chunkSize) {
    const chunk = parsedDishes.slice(i, i + chunkSize);
    await db
      .insert(dishes)
      .values(
        chunk.map((d) => ({
          id: d.id,
          restaurantId: d.restaurant_id,
          name: d.name,
          vegType: d.veg_type,
          jainFriendly: d.jain_friendly,
          spiceLevel: d.spice_level,
          allergens: d.allergens,
          price: d.price,
          prepMinutes: d.prep_minutes,
          rating: d.rating,
        }))
      )
      .onConflictDoUpdate({
        target: dishes.id,
        set: {
          restaurantId: sql`excluded.restaurant_id`,
          name: sql`excluded.name`,
          vegType: sql`excluded.veg_type`,
          jainFriendly: sql`excluded.jain_friendly`,
          spiceLevel: sql`excluded.spice_level`,
          allergens: sql`excluded.allergens`,
          price: sql`excluded.price`,
          prepMinutes: sql`excluded.prep_minutes`,
          rating: sql`excluded.rating`,
        },
      });
  }

  return { restaurants: parsedRestaurants.length, dishes: parsedDishes.length };
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("seed.ts")) {
  seedDatabase()
    .then((res) => {
      console.log(`Seeded ${res.restaurants} restaurants and ${res.dishes} dishes.`);
      return closeDb();
    })
    .catch((err) => {
      console.error("Seed failed:", err);
      process.exit(1);
    });
}
