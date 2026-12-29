import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { galleryPage } from "./gallery";
import { refusal } from "./http";
import { photoPage } from "./photo";
import { picture } from "./pictures";
import { searchPage } from "./search";

const app = new Hono<{ Bindings: Env }>();

app.use("/api/*", async (c, next) => {
  if (c.req.method !== "GET" && c.req.method !== "HEAD") {
    throw refusal(405, "This API only answers GET and HEAD.", {
      Allow: "GET, HEAD",
    });
  }
  await next();
  c.header("X-Content-Type-Options", "nosniff");
});

app.get("/api/health", (c) => c.json({ status: "ok" }));
app.get("/api/photos", galleryPage);
app.get("/api/photos/:id", photoPage);
app.get("/api/photos/:id/:file", picture);
app.get("/api/search", searchPage);

app.notFound(() => refusal(404, "Nothing is at this address.").getResponse());

app.onError((error) => {
  if (error instanceof HTTPException) return error.getResponse();
  console.error(JSON.stringify({ event: "error", message: error.message }));
  return refusal(
    500,
    "Something failed on our side; please try again later.",
  ).getResponse();
});

export default app;
