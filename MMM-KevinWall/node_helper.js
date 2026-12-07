/* MMM-KevinWall node_helper
 *
 * Reads the temperature of the Pi and tells the wall. The Pi has no fan, so
 * the wall makes Kevin move less when the Pi is hot. A browser cannot read
 * the temperature; this small part on the server side can.
 */
const fs = require("fs");
const NodeHelper = require("node_helper");

const FILE = "/sys/class/thermal/thermal_zone0/temp";

module.exports = NodeHelper.create({
  start () {
    this.timer = null;
  },

  read () {
    fs.readFile(FILE, "utf8", (err, text) => {
      const c = Number(text) / 1000;
      if (!err && isFinite(c)) this.sendSocketNotification("KW_TEMP", { c });
    });
  },

  socketNotificationReceived (name) {
    if (name !== "KW_WATCH") return;
    this.read();
    if (!this.timer) this.timer = setInterval(() => this.read(), 20 * 1000);
  }
});
