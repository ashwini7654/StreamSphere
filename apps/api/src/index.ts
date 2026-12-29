import express from 'express';
import cors from 'cors';

const app = express();
const port = Number(process.env.API_PORT || 4000);

app.use(cors());
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'streamsphere-api', version: '0.1.0' });
});

if (require.main === module) {
  app.listen(port, () => {
    console.log(`StreamSphere API listening on port ${port}`);
  });
}

export default app;
