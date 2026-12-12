import { randomBytes } from 'node:crypto';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import { hashPassword } from '../server/utils/password.js';
import { createPdfStorage, newStorageKey } from '../server/modules/resources/pdf-storage.js';

const database = 'learning_bridge_frontend_demo';
const user = 'lb_frontend_demo';
const port = Number(process.env.LOCAL_DEMO_MYSQL_PORT ?? 3317);
const appPort = Number(process.env.LOCAL_DEMO_APP_PORT ?? 3000);
const root = new URL('../.local-demo/', import.meta.url);
const secret = () => randomBytes(24).toString('hex');

function syntheticPdf() {
  const stream = 'BT /F1 16 Tf 50 750 Td (Learning Bridge - sample only) Tj 0 -28 Td (Trace a read through a pointer.) Tj ET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream'
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((object, i) => {
    const offset = pdf.length;
    pdf += (i + 1) + ' 0 obj\n' + object + '\nendobj\n';
    return String(offset).padStart(10,'0') + ' 00000 n \n';
  });
  const xref = pdf.length;
  pdf += 'xref\n0 6\n0000000000 65535 f \n' + offsets.join('') +
    'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
  return Buffer.from(pdf);
}

async function setup() {
  if (process.env.NODE_ENV === 'production' || process.argv[2] !== '--confirm-demo' ||
    ![port, appPort].every(p => Number.isInteger(p) && p >= 1024 && p <= 65535)) {
    throw new Error('DEMO_CONFIRMATION_REQUIRED');
  }
  const exists = await access(root).then(() => true, () => false);
  if (exists) throw new Error('DEMO_DIRECTORY_EXISTS');
  const db = await mysql.createConnection({ host:'127.0.0.1', port,
    user:process.env.LOCAL_DEMO_MYSQL_ADMIN ?? 'root',
    password:process.env.LOCAL_DEMO_MYSQL_ADMIN_PASSWORD ?? '', multipleStatements:true, charset:'utf8mb4' });
  try {
    const [[{found}]] = await db.query('SELECT COUNT(*) AS found FROM information_schema.schemata WHERE schema_name = ?', [database]);
    if (found) throw new Error('DEMO_DATABASE_EXISTS');
    const dbPassword = secret();
    await db.query("CREATE USER 'lb_frontend_demo'@'127.0.0.1' IDENTIFIED BY ?", [dbPassword]);
    await db.query('CREATE DATABASE learning_bridge_frontend_demo CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci');
    await db.query("GRANT SELECT, INSERT, UPDATE, DELETE, CREATE ON learning_bridge_frontend_demo.* TO 'lb_frontend_demo'@'127.0.0.1'");
    await db.query('USE learning_bridge_frontend_demo');
    await db.query(await readFile(new URL('../database/schema.sql', import.meta.url), 'utf8'));
    await db.query(await readFile(new URL('../database/seed-demo.sql', import.meta.url), 'utf8'));
    const accounts = [
      { id:1, login:'demo-giangvien', name:'Giảng viên mẫu', role:'instructor' },
      { id:2, login:'demo-quantri', name:'Quản trị viên mẫu', role:'admin' },
      { id:3, login:'demo-giangvien-2', name:'Giảng viên mẫu thứ hai', role:'instructor' }
    ];
    for (const account of accounts) {
      account.password = secret();
      await db.execute(
        'INSERT INTO users (id,login_name,display_name,password_hash,role,is_active) VALUES (?,?,?,?,?,1) ' +
        'ON DUPLICATE KEY UPDATE login_name=VALUES(login_name),display_name=VALUES(display_name),password_hash=VALUES(password_hash),is_active=1',
        [account.id,account.login,account.name,await hashPassword(account.password),account.role]);
    }
    await mkdir(root);
    const storage = createPdfStorage(fileURLToPath(new URL('storage/',root)));
    const file = syntheticPdf();
    const key = newStorageKey();
    await storage.initialize();
    const staged=await storage.stage(key);
    try { await staged.writeFile(file); } finally { await staged.close(); }
    await storage.promote(key);
    await storage.remove('staged', key);
    await db.execute("UPDATE resources SET storage_key=?,file_size_bytes=?,title='Phiếu đọc minh họa',original_filename='bai-doc-minh-hoa.pdf' WHERE id=1",[key,file.length]);
    await db.execute("UPDATE resources SET resource_type='external_url',external_url='https://example.org/fixture',storage_key=NULL,original_filename=NULL,media_type=NULL,file_size_bytes=NULL WHERE id=3");
    await db.query("UPDATE subjects SET title='Nhập môn lập trình C++' WHERE id=1; UPDATE lessons SET title=CASE id WHEN 1 THEN 'Con trỏ cơ bản' WHEN 2 THEN 'Hàm và tham số' ELSE 'Biến và phép gán' END; UPDATE guides SET status='published', title='Minh họa: Đọc và ghi qua con trỏ' WHERE id=1; UPDATE guides SET title='Minh họa: Tham số truyền theo giá trị' WHERE id=3; INSERT INTO guides (owner_id,lesson_id,title,status) VALUES (1,1,'Minh họa: Cần bổ sung ví dụ','changes_requested'),(1,2,'Minh họa: Cầu nối đã ẩn','hidden'),(3,3,'Bản nháp riêng của giảng viên thứ hai','draft'); INSERT INTO guide_lifecycle_events (guide_id,actor_id,action,previous_status,next_status,reason) VALUES (5,2,'request_changes','pending_review','changes_requested','Thêm ví dụ có chỉ rõ vị trí đọc.');");
    await writeFile(new URL('demo-access.txt',root),accounts.map(a=>a.role+' | '+a.login+' | '+a.password).join('\n')+'\n',{flag:'wx',mode:0o600});
    await writeFile(new URL('demo.env',root),[
      'NODE_ENV=development','LOCAL_DEMO=true','HOST=127.0.0.1','PORT='+appPort,'DB_HOST=127.0.0.1','DB_PORT='+port,
      'DB_NAME='+database,'DB_USER='+user,'DB_PASSWORD='+dbPassword,'SESSION_SECRET='+secret(),
      'FEEDBACK_APP_ORIGIN=http://127.0.0.1:'+appPort,'PILOT_EVENTS_ENABLED=false'
    ].join('\n')+'\n',{flag:'wx',mode:0o600});
    console.log('Local demo initialized. Access file: .local-demo/demo-access.txt');
  } finally { await db.end(); }
}
setup().catch(error=>{
  console.error('Demo setup stopped ('+(error.code ?? (error.message.startsWith('DEMO_')?error.message:'SETUP_FAILED'))+').');
  process.exitCode=1;
});
