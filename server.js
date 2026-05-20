const http = require("http");
const fs = require("fs/promises");
const path = require("path");
const { URL } = require("url");

const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, "data");
const DATA_FILE = path.join(DATA_DIR, "records.json");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".md": "text/markdown; charset=utf-8"
};

const server = http.createServer(async (request, response) => {
  try {
    const requestUrl = new URL(request.url, `http://${request.headers.host}`);

    if (requestUrl.pathname === "/api/records" && request.method === "GET") {
      return sendJson(response, await readRecords());
    }

    if (requestUrl.pathname === "/api/records" && request.method === "POST") {
      const record = normalizeRecord(await readJsonBody(request));
      const records = await readRecords();
      const index = records.findIndex((item) => item.id === record.id);
      if (index >= 0) {
        records[index] = record;
      } else {
        records.push(record);
      }
      records.sort(compareRecords);
      await writeRecords(records);
      return sendJson(response, record);
    }

    if (requestUrl.pathname.startsWith("/api/records/") && request.method === "DELETE") {
      const id = decodeURIComponent(requestUrl.pathname.slice("/api/records/".length));
      const records = await readRecords();
      await writeRecords(records.filter((record) => record.id !== id));
      return sendJson(response, { ok: true });
    }

    if (request.method !== "GET") {
      return sendText(response, 405, "Method Not Allowed");
    }

    return serveStatic(requestUrl.pathname, response);
  } catch (error) {
    const status = error.statusCode || 500;
    return sendJson(response, { error: error.message || "Server error" }, status);
  }
});

server.listen(PORT, () => {
  console.log(`Docházka běží na http://localhost:${PORT}`);
});

async function serveStatic(urlPath, response) {
  const cleanPath = urlPath === "/" ? "/index.html" : urlPath;
  const decodedPath = decodeURIComponent(cleanPath);
  const filePath = path.normalize(path.join(ROOT, decodedPath));
  const relativePath = path.relative(ROOT, filePath);

  if (relativePath.startsWith("..") || path.isAbsolute(relativePath) || relativePath.split(path.sep)[0] === "data") {
    return sendText(response, 403, "Forbidden");
  }

  try {
    const content = await fs.readFile(filePath);
    const contentType = MIME_TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream";
    response.writeHead(200, {
      "Content-Type": contentType,
      "Cache-Control": "no-store"
    });
    response.end(content);
  } catch (error) {
    if (error.code === "ENOENT") {
      return sendText(response, 404, "Not Found");
    }
    throw error;
  }
}

async function readRecords() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isValidRecord).sort(compareRecords) : [];
  } catch (error) {
    if (error.code === "ENOENT") {
      return [];
    }
    throw error;
  }
}

async function writeRecords(records) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DATA_FILE, `${JSON.stringify(records, null, 2)}\n`, "utf8");
}

function readJsonBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1024 * 1024) {
        const error = new Error("Request body is too large");
        error.statusCode = 413;
        reject(error);
        request.destroy();
      }
    });
    request.on("end", () => {
      try {
        resolve(JSON.parse(body || "{}"));
      } catch (error) {
        error.statusCode = 400;
        reject(error);
      }
    });
    request.on("error", reject);
  });
}

function normalizeRecord(record) {
  if (!isValidRecord(record)) {
    const error = new Error("Invalid attendance record");
    error.statusCode = 400;
    throw error;
  }

  const start = timeToMinutes(record.start);
  const end = timeToMinutes(record.end);
  if (end <= start) {
    const error = new Error("End time must be after start time");
    error.statusCode = 400;
    throw error;
  }

  return {
    id: record.id,
    date: record.date,
    start: record.start,
    end: record.end,
    project: String(record.project || "").trim(),
    description: String(record.description || "").trim()
  };
}

function isValidRecord(record) {
  return record
    && typeof record.id === "string"
    && /^[a-zA-Z0-9_-][a-zA-Z0-9_.:-]*$/.test(record.id)
    && /^\d{4}-\d{2}-\d{2}$/.test(record.date)
    && /^\d{2}:\d{2}$/.test(record.start)
    && /^\d{2}:\d{2}$/.test(record.end);
}

function compareRecords(a, b) {
  return `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`);
}

function timeToMinutes(time) {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

function sendJson(response, payload, status = 200) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  response.end(JSON.stringify(payload));
}

function sendText(response, status, text) {
  response.writeHead(status, {
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-store"
  });
  response.end(text);
}
