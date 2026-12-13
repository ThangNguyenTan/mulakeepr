import { describe, expect, it } from "vitest";
import { parseBankEml } from "./bankEmailParser";

const SYNTHETIC_CAKE_EML = [
  "From: Cake by VPBank <no-reply@cake.vn>",
  "Subject: [CAKE] Transaction Alert",
  "Content-Type: text/html; charset=UTF-8",
  "Content-Transfer-Encoding: quoted-printable",
  "",
  "<p>Kinh gui Quy khach NGUYEN VAN A. Th=C3=B4ng tin giao d=E1=BB=8Bch:</p>",
  "<p>S=E1=BB=91 th=E1=BA=BB =E2=80=A2=E2=80=A21234 Giao d=E1=BB=8Bch Thanh to=C3=A1n th=E1=BA=BB qua ECOM ",
  "Gi=C3=A1 tr=E1=BB=8B 1.250.000 =C4=91 V=C3=A0o l=C3=BAc 09:15 13/12/2026 ",
  "T=E1=BA=A1i Shopee VN Ngu=E1=BB=93n ti=E1=BB=81n T=C3=A0i kho=E1=BA=A3n t=C3=ADn d=E1=BB=A5ng</p>",
].join("\r\n");

const SYNTHETIC_VPBANK_EML = [
  "From: VPBank <customercare@care.vpb.com.vn>",
  "Subject: VPBank Balance Changed",
  "Content-Type: text/html; charset=UTF-8",
  "Content-Transfer-Encoding: quoted-printable",
  "",
  "<div>BI=E1=BA=BEN =C4=90=E1=BB=98NG S=E1=BB=90 D=C6=AF</div>",
  "<div>- 65,000 VND S=E1=BB=91 ti=E1=BB=81n thay =C4=91=E1=BB=95i / Changed Amount ",
  "Grab* TEST12345 N=E1=BB=99i dung / Transaction Content ",
  "11/12/2026 10:00:42 Th=E1=BB=9Di gian / Time</div>",
].join("\r\n");

describe("bankEmailParser", () => {
  it("parses Cake by VPBank credit card alert", () => {
    const rec = parseBankEml(SYNTHETIC_CAKE_EML, "msg-cake-1");
    expect(rec).not.toBeNull();
    expect(rec?.bank).toBe("Cake");
    expect(rec?.cardLabel).toBe("Cake · ••1234");
    expect(rec?.amount).toBe(1_250_000);
    expect(rec?.merchant).toBe("Shopee VN");
    expect(rec?.category).toBe("Shopping");
    expect(rec?.channel).toBe("ECOM");
    expect(rec?.dateIso).toBe("2026-12-13");
  });

  it("parses VPBank credit card balance change alert", () => {
    const rec = parseBankEml(SYNTHETIC_VPBANK_EML, "msg-vpb-1");
    expect(rec).not.toBeNull();
    expect(rec?.bank).toBe("VPBank");
    expect(rec?.cardLabel).toBe("VPBank Credit");
    expect(rec?.amount).toBe(65_000);
    expect(rec?.merchant).toBe("Grab* TEST12345");
    expect(rec?.category).toBe("Transport");
    expect(rec?.dateIso).toBe("2026-12-11");
  });

  it("returns null for non-bank text", () => {
    expect(parseBankEml("Hello world")).toBeNull();
  });
});
