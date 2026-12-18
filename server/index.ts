import { createApp } from "./app.js";
const { app } = createApp();
const port = Number(process.env.PORT || 4000);
app.listen(port, "127.0.0.1", () =>
  console.log(`Folio API running at http://127.0.0.1:${port}`),
);
