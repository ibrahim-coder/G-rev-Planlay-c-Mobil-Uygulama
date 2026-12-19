# Planım

Haftalık görev ve alışkanlık takip uygulaması. Okuma, yazılım çalışması, spor gibi günlük görevlerini hangi günler yapacağını belirlersin; uygulama her sabah hatırlatır, yapmadıysan gün içinde birkaç kez tekrar uyarır.

React Native ve Expo ile yazıldı. Android için hazırlandı, iOS'ta da çalışması beklenir ancak test edilmedi.

## Özellikler

- **Haftalık görevler:** Her görev için hangi günlerde yapılacağını seç (örneğin koşu sadece Pzt, Çar, Cmt).
- **İsteğe bağlı süre:** Görev başına 15 dk ile 2 saat arası süre belirle ya da boş bırak.
- **Günlük bildirimler:**
  - Her sabah 08:00'de o günün görevlerinin listesi
  - Yapılmamış görev varsa 12:30, 15:30, 18:30 ve 21:00'de hatırlatma
  - Bir görevi işaretleyince bildirimler yeniden kurulur, yapılan görev için uyarı gelmez
- **Bugün ekranı:** Günün ilerlemesi ve renkli görev kartları, dokununca tamamlanır.
- **Hafta ekranı:** Her görev için 7 günlük tablo, kaçırılan günler ve haftalık tamamlama yüzdesi.
- **Görev yönetimi:** Ekleme, düzenleme ve silme.
- **Açık ve koyu tema:** Telefonun ayarına göre otomatik seçilir.
- **Çevrimdışı çalışır:** Hesap veya sunucu yok, veriler yalnızca cihazda saklanır.

## Kurulum (geliştirme)

Gereksinimler: [Node.js](https://nodejs.org) ve telefonda [Expo Go](https://expo.dev/go) uygulaması.

```bash
git clone <bu-reponun-adresi>
cd planim
npm install
npx expo start
```

Terminalde çıkan QR kodu telefondaki Expo Go ile okut.

Sıfırdan başlamak istersen:

```bash
npx create-expo-app@latest planim --template blank
cd planim
npx expo install expo-notifications @react-native-async-storage/async-storage react-native-safe-area-context
```

Ardından `App.js` dosyasını bu repodaki dosyayla değiştir.

## Android APK oluşturma

Uygulamayı Expo Go olmadan telefona kalıcı kurmak için [EAS Build](https://docs.expo.dev/build/introduction/) kullanılır. Ücretsiz bir Expo hesabı gerekir.

1. `app.json` içindeki `android` bölümüne bir paket adı ekle:
   ```json
   "android": { "package": "com.senin.planim" }
   ```
2. `eas.json` içindeki `preview` profilini APK üretecek şekilde ayarla:
   ```json
   "preview": {
     "distribution": "internal",
     "android": { "buildType": "apk" }
   }
   ```
3. Build al:
   ```bash
   npx eas-cli@latest build --platform android --profile preview
   ```
4. Build bitince çıkan bağlantıyı telefonda aç, APK'yı indir ve kur. Android "bilinmeyen kaynaklardan yükleme" izni isteyebilir.

Bilgisayarında Git kurulu değilse build komutundan önce `EAS_NO_VCS=1` ortam değişkenini ayarla (Windows Komut İstemi: `set EAS_NO_VCS=1`).

## Yapılandırma

Bildirim saatleri `App.js` dosyasının en üstündeki ayarlardan değiştirilir:

```js
const MORNING = { h: 8, m: 0 };
const REMINDERS = [
  { h: 12, m: 30, title: 'Hâlâ vakit var' },
  { h: 15, m: 30, title: 'Zinciri kırma' },
  { h: 18, m: 30, title: 'Akşam oluyor' },
  { h: 21, m: 0, title: 'Gün bitmeden son şans' },
];
```

## Bildirimler nasıl çalışıyor

Uygulama sunucu kullanmaz, bildirimler telefonda yerel olarak planlanır. Uygulama her açıldığında ve her görev değişikliğinde önümüzdeki günlerin bildirimleri baştan kurulur. iOS aynı anda en fazla 64 bildirim tuttuğu için en fazla 60 bildirim planlanır, bu da yaklaşık 12 güne denk gelir.

Bilinen sınırlamalar:

- Uygulamayı 12 günden uzun süre açmazsan bildirimler biter. Açtığın an yeniden kurulur.
- Telefon yeniden başlatıldıktan sonra bildirimler uygulama bir kez açılana kadar yeniden kurulmayabilir.
- Bazı Android üreticileri (Samsung, Xiaomi, Huawei vb.) arka plandaki uygulamaları agresif kapatır. Uygulamanın pil kısıtlamasını kaldırmak (Ayarlar > Uygulamalar > Planım > Pil > Sınırsız) bildirimlerin zamanında gelmesine yardımcı olur.
- Bildirim zamanları tam saniyesinde değil, birkaç dakika sapmayla gelebilir.

## Kullanılan teknolojiler

- [React Native](https://reactnative.dev) ve [Expo](https://expo.dev)
- [expo-notifications](https://docs.expo.dev/versions/latest/sdk/notifications/) yerel bildirimler için
- [AsyncStorage](https://react-native-async-storage.github.io/async-storage/) yerel veri saklama için
- [react-native-safe-area-context](https://github.com/th3rdwave/react-native-safe-area-context) güvenli alan boşlukları için

## Proje yapısı

Tüm uygulama tek dosyada, `App.js` içinde yer alır: veri saklama, bildirim planlama ve üç ekran (Bugün, Hafta, Görevler).

## Lisans

Lisans eklemek için repoya bir `LICENSE` dosyası koy (örneğin MIT) ve burayı güncelle.
