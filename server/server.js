import app from './app.js';
import { port } from './config/env.js';

app.listen(port, () => console.log(`Learning Bridge demo đang chạy tại http://localhost:${port}`));
