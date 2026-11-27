require('tsx/cjs');

const dotenv = require("dotenv");
dotenv.config();

const express = require("express");
const cors = require("cors");
const authRoutes = require("./routes/auth.js");
const databaseRoutes = require("./routes/database.js");
const tableRoutes = require("./routes/table.js");

const app = express();
const PORT = process.env.PORT || 5001;

const proxyHops = Number(process.env.TRUST_PROXY_HOPS ?? (process.env.RENDER === 'true' ? 1 : 0));
if (Number.isInteger(proxyHops) && proxyHops > 0) app.set('trust proxy', proxyHops);

app.use(cors());

app.use(express.json());

app.use("/api/auth", authRoutes);
app.use("/api/databases", databaseRoutes);
app.use("/api/tables", tableRoutes);
app.use("/api/data", require("./routes/data.js"));
app.use("/api/keys", require("./routes/apiKeys.js"));

app.get("/", (req, res) => {
  res.json({ message: "QuickDB Authentication API is running!" });
});

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});