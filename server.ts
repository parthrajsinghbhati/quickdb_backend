import express = require("express");
import cors = require("cors");
import authRoutes from "./routes/auth";
import databaseRoutes from "./routes/database";
import tableRoutes from "./routes/table";

import dataRoutes from "./routes/data";
import apiKeyRoutes from "./routes/apiKeys";

const app = express();
const PORT = Number(process.env.PORT || 5001);

const proxyHops = Number(process.env.TRUST_PROXY_HOPS ?? (process.env.RENDER === 'true' ? 1 : 0));
if (Number.isInteger(proxyHops) && proxyHops > 0) app.set('trust proxy', proxyHops);

app.use(cors());

app.use(express.json());

app.use("/api/auth", authRoutes);
app.use("/api/databases", databaseRoutes);
app.use("/api/tables", tableRoutes);
app.use("/api/data", dataRoutes);
app.use("/api/keys", apiKeyRoutes);

app.get("/", (req, res) => {
  res.json({ message: "QuickDB Authentication API is running!" });
});

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
