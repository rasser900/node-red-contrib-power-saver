const { validationFailure } = require("./utils");

function getPriceData(node, msg) {
  const isConfigMsg = !!msg?.payload?.config;
  if (isConfigMsg) {
    return node.context().get("lastPriceData");
  }

  const input = convertMsg(msg);
  if (!validateInput(node, input)) {
    return null;
  }

  priceData = [...input.today, ...input.tomorrow];
  const source = input.source;
  node.context().set("lastPriceData", priceData);
  const statusMsg = priceData.length + " hours from " + source;
  node.status({ fill: "green", shape: "ring", text: statusMsg });
  return { priceData, source };
}

function validateInput(node, input) {
  ["today", "tomorrow"].forEach((arr) => {
    if (
      input[arr].some((day) => {
        return day.start === undefined || day.value === undefined;
      })
    ) {
      validationFailure(node, `Malformed entries in payload.${arr}. All entries must contain start and value.`);
    }
  });
  if (!input.today.length && !input.tomorrow.length) {
    validationFailure(node, "Payload has no data");
    return false;
  }

  return true;
}

/**
 * Get today and tomorrow data out of the input message.
 * Can accept 4 types of messages: Tibber, Nordpool, Energi Data Service, Strømligning or plain payload with data already converted.
 * @param {*} msg
 */
function convertMsg(msg) {
  const result = { source: "Unknown" };

  ["today", "tomorrow"].forEach((day) => {
    if (msg.payload?.viewer?.home?.currentSubscription?.priceInfo[day]) {
      result.source = "Tibber";
      result[day] = msg.payload.viewer.home.currentSubscription.priceInfo[day].map((v) => ({
        value: v.total,
        start: v.startsAt,
      }));
    } else if (msg.payload?.viewer?.homes && msg.payload?.viewer?.homes[0]?.currentSubscription?.priceInfo[day]) {
      result.source = "Tibber";
      result[day] = msg.payload.viewer.homes[0].currentSubscription.priceInfo[day].map((v) => ({
        value: v.total,
        start: v.startsAt,
      }));
    } else if (msg.payload?.attributes?.prices && Array.isArray(msg.payload.attributes.prices) && msg.payload.attributes.prices[0]?.price !== undefined && msg.payload.attributes.prices[0]?.start && msg.payload.attributes.prices[0]?.end) {
      result.source = "Strømligning";
      const allPrices = msg.payload.attributes.prices.map((v) => ({
        value: v.price,
        start: v.start,
      }));
      const now = new Date();
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      const tomorrowStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
      const tomorrowEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2, 0, 0, 0, 0);
      
      if (day === "today") {
        result[day] = allPrices.filter((v) => {
          const startDate = new Date(v.start);
          return startDate >= todayStart && startDate < tomorrowStart;
        });
      } else {
        result[day] = allPrices.filter((v) => {
          const startDate = new Date(v.start);
          return startDate >= tomorrowStart && startDate < tomorrowEnd;
        });
      }
    } else if (msg.payload?.attributes && msg.payload.attributes["raw_" + day] && msg.payload.attributes["raw_" + day][0]?.hour && msg.payload.attributes["raw_" + day][0]?.price !== undefined) {
      result.source = "Energi Data Service";
      result[day] = msg.payload.attributes["raw_" + day]
        .filter((v) => v.price !== undefined && v.price !== null)
        .map((v) => ({
          value: v.price,
          start: v.hour,
        }));
    } else if (msg.data?.new_state?.attributes["raw_" + day]) {
      result.source = "Nordpool";
      result[day] = msg.data.new_state.attributes["raw_" + day]
        .filter((v) => v.value !== undefined && v.value !== null)
        .map((v) => ({
          value: v.value,
          start: v.start,
        }));
    } else if (msg.data?.attributes && msg.data?.attributes["raw_" + day]) {
      result.source = "Nordpool";
      result[day] = msg.data.attributes["raw_" + day]
        .filter((v) => v.value !== undefined && v.value !== null)
        .map((v) => ({
          value: v.value,
          start: v.start,
        }));
    } else if (msg.payload?.attributes && msg.payload.attributes["raw_" + day]) {
      result.source = "Nordpool";
      result[day] = msg.payload.attributes["raw_" + day]
        .filter((v) => v.value !== undefined && v.value !== null)
        .map((v) => ({
          value: v.value,
          start: v.start,
        }));
    } else if (msg.payload?.attributes && msg.payload.attributes[day]) {
      result.source = "Energi Data Service";
      result[day] = msg.payload.attributes["raw_" + day]
        .filter((v) => v.price !== undefined && v.price !== null)
        .map((v) => ({
          value: v.price,
          start: v.hour,
        }));
    } else {
      result.source = "Other";
      result[day] = msg.payload[day] || [];
    }
  });

  return result;
}

module.exports = {
  getPriceData,
  convertMsg,
};
