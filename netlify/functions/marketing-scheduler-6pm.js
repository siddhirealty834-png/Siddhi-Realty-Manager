const scheduler = require("./marketing-scheduler");

exports.handler = scheduler.handler;
exports.config = { schedule: "30 12 * * *" };
