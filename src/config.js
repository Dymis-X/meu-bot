const path = require("path");
require("dotenv").config();

module.exports = {
  token: process.env.HIGHRISE_TOKEN || "",
  room: process.env.HIGHRISE_ROOM || "",
  nvidiaApiKey: process.env.NVIDIA_API_KEY || "",
  memoryFilePath: process.env.MEMORY_FILE_PATH || path.join(__dirname, "..", "data", "memory.json")
};
