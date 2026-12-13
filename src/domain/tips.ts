export interface DailyTip {
  id: string;
  yieldText: string;
  timeEn: string;
  timeVi: string;
  en: {
    title: string;
    steps: string[];
  };
  vi: {
    title: string;
    steps: string[];
  };
}

export const DAILY_TIPS: DailyTip[] = [
  {
    id: "tip-chotot-flip",
    yieldText: "150,000 – 300,000 ₫",
    timeEn: "45 min",
    timeVi: "45 phút",
    en: {
      title: "Sell 2–3 unused gadgets or clothes on Cho Tot / FB Marketplace",
      steps: [
        "Pick 2 items sitting unused for 60+ days (keyboard, headphones, jacket).",
        "Take 3 daylight photos on a clean desk and price 15% below similar listings.",
        "Post to Cho Tot + local district buy/sell group with cash or VietQR pickup.",
      ],
    },
    vi: {
      title: "Thanh lý 2–3 món đồ ít dùng trên Chợ Tốt hoặc nhóm Facebook",
      steps: [
        "Chọn 2 món để không quá 60 ngày (bàn phím, tai nghe, áo khoác).",
        "Chụp 3 tấm ảnh đủ sáng trên bàn gọn và đặt giá thấp hơn mặt bằng 15%.",
        "Đăng lên Chợ Tốt + nhóm thanh lý quận, ưu tiên nhận tiền mặt hoặc VietQR.",
      ],
    },
  },
  {
    id: "tip-1h-coaching",
    yieldText: "120,000 – 200,000 ₫",
    timeEn: "60 min",
    timeVi: "60 phút",
    en: {
      title: "Offer a 1-hour English conversation or CV review session",
      steps: [
        "Post a concise 3-line offer in alumni or junior dev Discord/Facebook groups.",
        "Cap the slot at 60 minutes via Google Meet with concrete feedback notes.",
        "Collect payment via VietQR before sending the annotated PDF.",
      ],
    },
    vi: {
      title: "Nhận 1 buổi kèm nói tiếng Anh hoặc sửa CV trong 60 phút",
      steps: [
        "Đăng tin ngắn 3 dòng trong nhóm sinh viên hoặc cộng đồng ngành của bạn.",
        "Chốt đúng 1 slot 60 phút qua Google Meet kèm file góp ý cụ thể.",
        "Nhận chuyển khoản VietQR trước khi gửi bản CV đã chỉnh sửa.",
      ],
    },
  },
  {
    id: "tip-subscription-audit",
    yieldText: "100,000 – 180,000 ₫",
    timeEn: "25 min",
    timeVi: "25 phút",
    en: {
      title: "Audit recurring subscriptions & bank/e-wallet bill vouchers",
      steps: [
        "Check App Store, Google Play, and ACB/Cake auto-debits for idle plans.",
        "Cancel 1 unused tier immediately and apply electricity/fiber cashback codes.",
        "Move the saved amount straight into your Emergency Fund.",
      ],
    },
    vi: {
      title: "Rà soát gói đăng ký tự động trừ tiền & voucher hoàn tiền ví",
      steps: [
        "Kiểm tra lịch sử trừ tiền tự động trên App Store, Google Play và ACB/Cake.",
        "Hủy ngay 1 gói không dùng và áp mã hoàn tiền điện/nước/internet.",
        "Chuyển thẳng số tiền vừa giữ lại vào quỹ Dự phòng.",
      ],
    },
  },
  {
    id: "tip-canva-deck",
    yieldText: "150,000 – 250,000 ₫",
    timeEn: "50 min",
    timeVi: "50 phút",
    en: {
      title: "Clean up a slide deck or Shopee product banner for a local shop",
      steps: [
        "Message 3 small local sellers on Facebook/Instagram with messy product photos.",
        "Offer a crisp 5-image Shopee/TikTok Shop template pack for 150k ₫.",
        "Deliver PNGs + Canva link via Zalo after VietQR confirmation.",
      ],
    },
    vi: {
      title: "Thiết kế nhanh bộ 5 ảnh bìa Shopee/TikTok Shop cho shop nhỏ",
      steps: [
        "Nhắn 3 shop nhỏ trên Facebook/Instagram đang dùng ảnh sản phẩm thiếu đồng bộ.",
        "Đề nghị gói làm gọn 5 ảnh mẫu trên Canva giá 150k ₫ giao trong ngày.",
        "Gửi file PNG + link Canva qua Zalo sau khi nhận VietQR.",
      ],
    },
  },
  {
    id: "tip-vietqr-cashback",
    yieldText: "100,000 – 150,000 ₫",
    timeEn: "20 min",
    timeVi: "20 phút",
    en: {
      title: "Claim Cake / VPBank credit card cashback & dining promos",
      steps: [
        "Open Cake and VPBank app reward tabs before paying today's fixed bills.",
        "Redeem accrued points or merchant codes for groceries/coffee.",
        "Transfer the equivalent cash savings from ACB to your Savings Vault.",
      ],
    },
    vi: {
      title: "Đổi điểm hoàn tiền thẻ Cake / VPBank cho hóa đơn cố định",
      steps: [
        "Mở mục Ưu đãi trên app Cake và VPBank trước khi thanh toán hóa đơn.",
        "Đổi điểm tích lũy hoặc mã giảm giá siêu thị/cà phê đang có.",
        "Chuyển đúng số tiền tiết kiệm được từ ACB vào Quỹ Tiết kiệm.",
      ],
    },
  },
  {
    id: "tip-subtitle-short",
    yieldText: "120,000 – 200,000 ₫",
    timeEn: "45 min",
    timeVi: "45 phút",
    en: {
      title: "Add Vietnamese/English captions for 2 short Reels/TikToks",
      steps: [
        "Pitch creators or small coaches whose Reels lack clean burned-in subtitles.",
        "Use CapCut auto-captions + manual typo polish in under 20 minutes per clip.",
        "Charge 100k ₫ per 60-second video via VietQR.",
      ],
    },
    vi: {
      title: "Làm phụ đề song ngữ hoặc chỉnh sub cho 2 video TikTok/Reels",
      steps: [
        "Tìm các kênh bán hàng hoặc chia sẻ kiến thức chưa gắn phụ đề rõ nét.",
        "Dùng CapCut tạo sub tự động rồi sửa chính tả trong 20 phút/video.",
        "Nhận 100k ₫/clip 60 giây qua chuyển khoản VietQR.",
      ],
    },
  },
  {
    id: "tip-book-bundle",
    yieldText: "100,000 – 180,000 ₫",
    timeEn: "30 min",
    timeVi: "30 phút",
    en: {
      title: "Bundle 4–5 finished books for a quick weekend sale",
      steps: [
        "Group 4 related books (tech, business, or novels) into one single bundle.",
        "Price the bundle at 45% of cover price for fast same-day pickup.",
        "Post in local reader groups and log the cash straight to your wallet.",
      ],
    },
    vi: {
      title: "Gom combo 4–5 cuốn sách đã đọc để bán nhanh trong ngày",
      steps: [
        "Xếp 4–5 cuốn cùng chủ đề (kỹ năng, kinh doanh, tiểu thuyết) thành 1 combo.",
        "Đặt giá combo bằng 45% giá bìa để người mua chốt nhanh không trả giá.",
        "Đăng vào nhóm đọc sách khu vực và ghi tiền thu về vào ví.",
      ],
    },
  },
  {
    id: "tip-batch-coffee",
    yieldText: "100,000 – 140,000 ₫",
    timeEn: "15 min",
    timeVi: "15 phút",
    en: {
      title: "Skip 2 café/delivery orders today and sweep the cash",
      steps: [
        "Brew coffee or tea at home and pack lunch instead of ordering delivery.",
        "Avoid 65k ₫ drink + 35k ₫ shipping/service fees in one shot.",
        "Move 100,000 ₫ from ACB into Savings Vault immediately.",
      ],
    },
    vi: {
      title: "Tự pha cà phê & ăn trưa tại nhà hôm nay để giữ lại 100k+",
      steps: [
        "Tự pha cà phê sáng và chuẩn bị cơm trưa thay vì đặt app giao đồ.",
        "Tiết kiệm ngay tiền nước 65k ₫ + phí ship và phụ phí 35k ₫.",
        "Chuyển ngay 100.000 ₫ từ ACB sang Quỹ Tiết kiệm.",
      ],
    },
  },
  {
    id: "tip-notion-template",
    yieldText: "100,000 – 250,000 ₫",
    timeEn: "60 min",
    timeVi: "60 phút",
    en: {
      title: "Package a clean Notion or Google Sheets tracker you already use",
      steps: [
        "Duplicate your personal study, habit, or freelance invoice tracker.",
        "Strip personal data and write a 4-bullet setup guide.",
        "Share in student or freelancer communities for 50k–100k ₫ per copy.",
      ],
    },
    vi: {
      title: "Đóng gói file Notion hoặc Google Sheets bạn đang dùng để bán lẻ",
      steps: [
        "Nhân bản bảng theo dõi học tập, thói quen hoặc báo giá freelance của bạn.",
        "Xóa dữ liệu cá nhân và viết hướng dẫn dùng nhanh 4 dòng.",
        "Chia sẻ trong nhóm sinh viên/freelancer với giá 50k–100k ₫ mỗi bản.",
      ],
    },
  },
  {
    id: "tip-micro-bugfix",
    yieldText: "150,000 – 300,000 ₫",
    timeEn: "60 min",
    timeVi: "60 phút",
    en: {
      title: "Pick up a 1-hour CSS/HTML/Excel fix in local dev/office groups",
      steps: [
        "Scan Facebook dev or Excel/VBA help groups for urgent small fixes.",
        "Fix a broken mobile layout, formula, or WordPress tweak in 45 minutes.",
        "Send a short screen-recording proof and collect via VietQR.",
      ],
    },
    vi: {
      title: "Nhận sửa nhanh 1 lỗi CSS/Excel/WordPress trong 60 phút",
      steps: [
        "Lướt nhóm hỏi đáp Excel, WordPress hoặc lập trình tìm ca cần gấp.",
        "Xử lý gọn lỗi công thức, bảng biểu hoặc giao diện mobile trong 45 phút.",
        "Quay clip ngắn kiểm tra kết quả và nhận thanh toán VietQR.",
      ],
    },
  },
];

export function selectDailyTip(dateIso: string, tips: DailyTip[] = DAILY_TIPS): DailyTip {
  if (tips.length === 0) return DAILY_TIPS[0];
  let hash = 0;
  for (let i = 0; i < dateIso.length; i++) {
    hash = (hash * 31 + dateIso.charCodeAt(i)) >>> 0;
  }
  return tips[hash % tips.length];
}
