const { GoogleGenAI } = require("@google/genai");
const env = require("../config/env");
const logger = require("../utils/logger");

function buildProductCatalog(products) {
  if (!products?.length) {
    return "No products are currently available.";
  }

  return products
    .map((product, index) => {
      return `${index + 1}. ${product.name} - ${product.description} (${product.price} ${product.currency})`;
    })
    .join("\n");
}

class AiServiceError extends Error {
  constructor(message, cause) {
    super(message);
    this.name = "AiServiceError";
    this.cause = cause;
  }
}

async function generateSalesReply({ products, customerMessage }) {
  const message = customerMessage?.trim();
  if (!message) {
    throw new AiServiceError("Customer message is empty");
  }

  try {
    logger.info("ai", "Generating Gemini reply", {
      model: env.geminiModel,
    });

    const ai = new GoogleGenAI({
      apiKey: env.geminiKey,
    });

    const prompt = `
You are a professional WhatsApp sales assistant.

Keep responses:
- Short
- Friendly
- Clear
- Sales oriented

Products:
${buildProductCatalog(products)}

Customer message:
"${message}"

Reply in the same language as the customer.
`;

    const response = await ai.models.generateContent({
      model: env.geminiModel,
      contents: prompt,
    });

    const reply = response.text;

    if (!reply) {
      throw new Error("Empty Gemini response");
    }

    logger.info("ai", "Gemini reply generated successfully");

    return reply.trim();
  } catch (error) {
    logger.error("ai", "Gemini API request failed", error);
    throw new AiServiceError(
      "Failed to generate AI reply from Gemini",
      error
    );
  }
}

module.exports = {
  generateSalesReply,
  AiServiceError,
};