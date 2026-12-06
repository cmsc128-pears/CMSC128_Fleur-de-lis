// blumeMockFlow.js — temporary guided placeholder flow for Create with Blume UI (replaced by Gemini in Commit 5)

import sampleBouquetImg from "../assets/images/ai_img_sample.jpg";

export const INITIAL_BLUME_PROMPT =
  "What wonderful milestone or special moment are we celebrating today?";

export const MOCK_BOUQUET_SUMMARY = {
  title: "Your Stargazer & Dahlia Bouquet for Your Girlfriend",
  intro: "Here is a quick recap of your romantic arrangement, carefully chosen for her! ✨",
  items: [
    {
      name: "Stargazer Lily (8)",
      price: 1500,
      note: "Showy, fragrant blooms that express passionate admiration and deep love.",
    },
    {
      name: "Pink Dahlia (3)",
      price: 225,
      note: "Charming pink blooms that add a sweet, affectionate touch.",
    },
    {
      name: "Eucalyptus (1 bundle)",
      price: 300,
      note: "Fresh, silvery greenery with a calming scent.",
    },
    {
      name: "White Kraft Paper (1)",
      price: 300,
      note: "A clean, elegant wrap to make the colors pop.",
    },
  ],
  total: 2325,
  closing: "She is going to adore this thoughtful mix!",
};

// Returns the next mock Blume turn based on the current guided step
export function getNextMockTurn(stepIndex, userText) {
  const clean = userText.trim();
  const lower = clean.toLowerCase();

  // Step 0: user answered the occasion -> ask about recipient & vibe
  if (stepIndex === 0) {
    return {
      nextStep: 1,
      suggestedTitle: `${clean} Bouquet`,
      reply: {
        type: "text",
        text: "Who is the lucky recipient, and what is their personality or favorite vibe like?",
      },
      quickChips: ["Girlfriend", "Mom", "Best Friend", "Partner"],
    };
  }

  // Step 1: user answered recipient -> ask about blooms/colors
  if (stepIndex === 1) {
    return {
      nextStep: 2,
      suggestedTitle: `Flowers for my ${clean.toLowerCase()}`,
      reply: {
        type: "text",
        text: "Do you have any specific blooms, colors, or feelings in mind that you'd love to include?",
      },
      quickChips: ["Roses", "Sunflowers", "Tulip", "No preference"],
    };
  }

  // Step 2: user answered blooms/colors -> show bouquet summary + 1-token confirmation
  if (stepIndex === 2) {
    return {
      nextStep: 3,
      suggestedTitle: null,
      reply: {
        type: "summary",
        summary: MOCK_BOUQUET_SUMMARY,
      },
      quickChips: ["Yes", "No", "I have some changes"],
    };
  }

  // Step 3+: user responded to the summary confirmation
  if (/^yes\b/i.test(lower)) {
    return {
      nextStep: 4,
      suggestedTitle: null,
      consumesCredit: true,
      reply: {
        type: "preview",
        text: "Tada! Your heartfelt bouquet is complete and looking absolute perfection. Here's a peek at your custom creation and total: ₱2,325.00. Shall we lock in this design for your special occasion? 🌷💗",
        imageUrl: sampleBouquetImg,
        summary: MOCK_BOUQUET_SUMMARY,
      },
      quickChips: [],
    };
  }

  if (/change|edit|swap/i.test(lower)) {
    return {
      nextStep: 2,
      suggestedTitle: null,
      reply: {
        type: "text",
        text: "Of course! Tell me which flowers, colors, or wrapper you'd like to change 🌷",
      },
      quickChips: ["Roses", "Sunflowers", "Tulip", "Pink Wrapper"],
    };
  }

  return {
    nextStep: 3,
    suggestedTitle: null,
    reply: {
      type: "text",
      text: "No rush at all! Let me know whenever you want to tweak the blooms or generate your preview ✨",
    },
    quickChips: ["Yes", "I have some changes"],
  };
}
