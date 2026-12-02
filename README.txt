PELIKAN AI - TERMUX KURULUMU

1) Bu klasörü Termux'ta aç.
2) Python 3 kurulu olmalı:
   pkg update
   pkg install python

3) API anahtarını yalnızca kendi Termux ortamında ayarla:
   export OPENAI_API_KEY="BURAYA_API_ANAHTARIN"

4) Sunucuyu başlat:
   python server.py

5) Android tarayıcıdan aç:
   http://127.0.0.1:8000

ÖNEMLİ:
- API anahtarını index.html, app.js veya başka tarayıcı dosyasına yazma.
- Anahtarı kimseyle paylaşma ve herkese açık GitHub deposuna koyma.
- Gerçek AI yanıtları için API hesabı ve kullanım ücreti gerekebilir.
- Bu ilk sürüm sohbet geçmişini yalnızca sayfa açıkken bellekte tutar.
- İnternete herkese açmadan önce kullanıcı girişi, istek sınırı, güvenlik ve gizlilik önlemleri eklenmelidir.
