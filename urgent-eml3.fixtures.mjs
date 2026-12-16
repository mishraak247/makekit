export const emlSample=[
 'From: synthetic@example.test', 'Subject: Synthetic', 'MIME-Version: 1.0',
 'Content-Type: multipart/alternative;', '\tboundary="mk:bound"', '',
 'preamble',
 '--mk:bound', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: quoted-printable', '',
 'caf=C3=A9', '--mk:bound-NOT-A-DELIMITER', 'Soft=','Break.',
 '--mk:bound', 'Content-Type: text/html; charset=utf-8','Content-Transfer-Encoding: base64','',
 Buffer.from('<img src="https://example.invalid/image" onerror="alert(1)"><script>alert(2)</script>').toString('base64'),
 '--mk:bound','Content-Type: text/plain', 'Content-Disposition: attachment; filename="private.txt"','','SHOULD NOT APPEAR',
 '--mk:bound--','epilogue'
].join('\r\n');
