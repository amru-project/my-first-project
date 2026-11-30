# my-first-project
pertama kali buat Bot WhatsApp dan pembuatan nya juga di bantu sama ai Claude dan aku mencoba upload di gthub agar semua teman" ku dan yang lain nya bisa Coba juga project ku juga btw Ini pertama kali aku Buat ya jika ada kesalahan mohon dimaafkan

🤖 WhatsApp Sticker Bot

Bot WhatsApp berbasis Node.js menggunakan Baileys.

✨ Fitur

- Membuat stiker dari gambar dan video.
- Mengubah video atau voice note menjadi MP3.
- Mengubah audio menjadi voice note.
- Membuat video kotak dengan suara.
- Pairing WhatsApp menggunakan kode.
- Menu bantuan dan ping.

📦 Persyaratan

- Android dengan Termux atau komputer.
- Node.js dan NPM.
- FFmpeg.

⚙️ Instalasi di Termux

Install kebutuhan:

pkg update && pkg upgrade
pkg install nodejs ffmpeg git

Clone repository:

git clone https://github.com/amru-project/my-first-project.git

Masuk ke folder:

cd my-first-project

Install dependency:

npm install

🚀 Menjalankan Bot

Jalankan perintah:

npm start

Masukkan nomor WhatsApp dengan kode negara.

Contoh:

6281234567890

Bot akan memberikan kode pairing.

Buka WhatsApp:

1. Masuk ke Perangkat tertaut.
2. Pilih Tautkan perangkat.
3. Pilih Tautkan dengan nomor telepon saja.
4. Masukkan kode pairing dari Termux.

📱 Daftar Perintah

Perintah| Fungsi
".menu"| Menampilkan menu
".ping"| Mengecek bot
".s"| Membuat stiker
`.s nama| author`
".audio"| Mengubah media menjadi MP3
".vn"| Mengubah media menjadi voice note
".sa"| Membuat video kotak dengan suara

💡 Cara Menggunakan

Membuat stiker:
Kirim gambar dengan caption ".s" atau reply gambar dengan ".s".

Mengubah video menjadi MP3:
Reply video dengan ".audio".

Mengubah audio menjadi voice note:
Reply audio dengan ".vn".

Membuat video kotak:
Reply video dengan ".sa".

⚠️ Catatan

- Jangan membagikan kode pairing kepada orang lain.
- Jangan upload folder "session/".
- Bot harus tetap berjalan agar bisa menerima pesan.
- Gunakan bot secara bijak dan jangan melakukan spam.

👨‍💻 Credits

Created by amru-project.

Project ini dibuat untuk belajar Node.js dan WhatsApp Bot.
