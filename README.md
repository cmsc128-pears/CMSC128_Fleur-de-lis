# _Fleur_

## 🌷 App Concept

**Fleur** is a bouquet customization app built for people who want more control over how their flowers look instead of relying only on common shop displays.

It is designed for individuals planning special occasions such as birthdays, anniversaries, or Valentine's Day, who may struggle to describe their design preferences or imagine how different flowers would look together.

Fleur addresses this by allowing users to create and customize bouquet designs directly from their phones, whether they are at home, in a café, or planning an event elsewhere. With AI integration, users can explore bouquet ideas based on their preferences and visualize possible combinations.

Once satisfied with their design, they can save and share it as a reference template for their florist. Unlike traditional flower-shopping experiences with limited preset arrangements, Fleur offers a more personalized and interactive way to communicate their vision, making the process of designing and ordering flowers easier, more creative, and more personal.

---

## 👩‍💻 Developers ( p e a r s )
- **P**ercie Louise Y. Samaniego ( @perky-boo25 )
- **E**rine Lourdes L. Medalla ( @e-rine )
- **A**drienne Nicole V. Tipon ( @strg-ze )
- **R**yona Cassandra P. Honrado ( @rcssndr )
- **S**amantha F. Mok ( @smnthmk )

---

## ✨ Key Features

### 🌷 Browse & Discover Bouquets
- **Browse & Filter:** Explore preset bouquets with search and filters for flowers, colors, occasions, moods, and price.
- **Bouquet Details:** View flower selections, meanings, pricing options, and related recommendations.
- **Favorites & Likes:** Save preset bouquets and custom designs with real-time Firestore syncing.

### 💐 Two Ways to Create

- **Create Your Own:** Build a bouquet through a guided 4-step process: **Flowers → Fillers → Wrappers & Ribbons → Add-ons**. Uses live shop inventory, color-based stock tracking, and a basket with itemized pricing.
- **Blume Assistant:** Get help while customizing through a floating AI florist powered by Google Gemini. It can check your basket, answer flower-care questions, and help with simple budget calculations in English or Taglish.
- **Create with Blume:** Have a guided AI florist consultation to design a bouquet based on the recipient, occasion, preferences, and budget. Includes quick replies, creative suggestions, and conversation history synced across devices.

### 🖼️ Bouquet Previews & Export
- **AI Bouquet Generation:** Generate 3:4 bouquet previews using SiliconFlow's `Tongyi-MAI/Z-Image-Turbo`, with consistent styling and detailed bouquet specifications.
- **Preview Caching:** Identical bouquet selections reuse the same generated image through SHA-256 content-based caching.
- **Save & Download:** Save designs permanently to **Profile → Your Designs**, download bouquet previews, or export a high-resolution florist reference sheet with recipient details and itemized pricing.

### 🔐 Accounts & Security
- **Authentication:** Register with email and password or continue as a guest through Firebase Authentication.
- **Daily Generation Tokens:** Registered users receive **5 tokens/day**, while guests receive **1 token/day**. Tokens reset at midnight (Asia/Manila), and failed or cancelled generations do not consume tokens.
- **Security & Validation:** Includes AI prompt-injection protection, safe Markdown rendering, and Firestore Security Rules for user data, shop catalogs, likes, and generation quotas.

---

## 🛠️ Tech Stack

- **Frontend:** React 19, Vite 8, CSS Custom Properties
- **Backend:** Firebase Authentication, Cloud Firestore
- **AI:** Google Gemini (`@google/genai`), SiliconFlow (`Tongyi-MAI/Z-Image-Turbo`)
- **Export & Hosting:** `html-to-image`, Vercel, API and image proxy routes
