const scheduler = require("./marketing-scheduler");

// All scheduled execution is centralized in marketing-scheduler.js.
exports.handler = scheduler.handler;
