// ONE-TIME script: copies the six JSON files into Firestore (free Spark plan, no Storage needed).
// Pictures stay in your project's  public/images/...  folders; the `image` paths in the data are kept as they are.
//
// How to run:
//   1. Firebase console > Firestore > Rules: temporarily allow writes (allow read, write: if true;).
//   2. Add `import "./services/seedInventory.js";` to main.jsx and run `npm run dev`.
//   3. In the browser console:  await seedInventory()
//   4. Remove the import again and put the real rules back (firestore.rules).
// Running it again overwrites items with the same id, so no duplicates.

import { doc, writeBatch } from "firebase/firestore";
import { db } from "./firebase.js";
import addonsData from "../data/addons.json";
import bouquetsData from "../data/bouquets.json";
import fillersData from "../data/fillers.json";
import flowersData from "../data/flowers.json";
import ribbonsData from "../data/ribbons.json";
import wrappersData from "../data/wrappers.json";

const SOURCES = {
  flowers: flowersData,
  fillers: fillersData,
  wrappers: wrappersData,
  ribbons: ribbonsData,
  addons: addonsData,
  bouquets: bouquetsData,
};

export async function seedInventory() {
  for (const [name, json] of Object.entries(SOURCES)) {
    const batch = writeBatch(db); // a batch holds up to 500 writes; each file is far smaller
    json.items.forEach((item) => batch.set(doc(db, name, item.id), item));
    await batch.commit();
    console.log(`seeded ${name}: ${json.items.length} items`);
  }
  console.log("done");
}

window.seedInventory = seedInventory;