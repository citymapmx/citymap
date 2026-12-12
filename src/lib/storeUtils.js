export const PAYMENT_OPTIONS = [
  { id: "efectivo", label: "Efectivo" },
  { id: "transferencia", label: "Transferencia" },
  { id: "tarjeta", label: "Tarjeta" },
];

// En domicilio no se ofrece pago con tarjeta: solo efectivo o
// transferencia. Recoger y comer en el lugar conservan las tres opciones.
export function paymentOptionsForOrderType(orderType) {
  return orderType === "delivery"
    ? PAYMENT_OPTIONS.filter((option) => option.id !== "tarjeta")
    : PAYMENT_OPTIONS;
}

export function normalizePaymentMethod(orderType, paymentMethod) {
  return paymentOptionsForOrderType(orderType).some((option) => option.id === paymentMethod)
    ? paymentMethod
    : "efectivo";
}

// Prefijo telefónico por país de la ciudad del negocio. Sin país
// conocido se asume México, como antes.
export const WHATSAPP_DIAL_CODES = { mx: "52", us: "1", ca: "1", es: "34", fr: "33", gb: "44", ar: "54", co: "57", jp: "81" };

export function whatsappNumberForCountry(value, countryCode = "mx") {
  const digits = String(value || "").replace(/\D/g, "");
  if (!digits) return "";
  const dial = WHATSAPP_DIAL_CODES[String(countryCode || "mx").toLowerCase()] || "52";
  // Ya trae el prefijo del país (más largo que el número nacional).
  if (digits.startsWith(dial) && digits.length > 10) return digits;
  if (dial === "1" && digits.length === 11 && digits.startsWith("1")) return digits;
  return dial + digits;
}

export function buildWhatsAppMessage(cartItems, business, customerName = "", orderType = "pickup", address = "", generalNotes = "", paymentMethod = "efectivo", currency = "MXN") {
  // Forma de pago: efectivo | transferencia | tarjeta (efectivo por defecto).
  const paymentLabels = { efectivo: "Efectivo", transferencia: "Transferencia", tarjeta: "Tarjeta" };
  const paymentLabel = paymentLabels[normalizePaymentMethod(orderType, paymentMethod)];
  // Format price ($95 or $95.50)
  const f = (val) => {
    const n = Number(val) || 0;
    return "$" + (n % 1 === 0 ? n.toFixed(0) : n.toFixed(2));
  };
  const SEP = "- - - - - - - - - - - - - - - - - - - -\n";

  const cleanOptHeader = (name) => {
    if (!name) return "";
    let clean = String(name).trim();
    clean = clean.replace(/^elige\s+(el|la|los|las|tu|tus)\s+/i, "");
    return clean.charAt(0).toUpperCase() + clean.slice(1);
  };

  let msg = `*NUEVO PEDIDO VÍA CITYMAP*\n`;
  msg += `${SEP}`;
  msg += `*DATOS DEL CLIENTE*\n`;
  if (customerName.trim()) {
    msg += `Nombre: ${customerName.trim()}\n`;
  }
  
  if (orderType === "delivery") {
    msg += `Método: Envío a domicilio\n`;
    if (address.trim()) {
      msg += `Dirección: ${address.trim()}\n`;
    }
  } else if (orderType === "dinein") {
    msg += `Método: Comer en el lugar\n`;
  } else {
    msg += `Método: Pasar a recoger\n`;
  }
  msg += `Pago: ${paymentLabel}\n`;
  
  msg += `\n${SEP}`;
  msg += `*DETALLE DEL PEDIDO*\n\n`;

  // Group items by category name
  const groups = {};
  let total = 0;

  cartItems.forEach(item => {
    const itemTotal = item.unitTotal * item.quantity;
    total += itemTotal;

    const catName = item.product?.cat_name || "General";
    if (!groups[catName]) {
      groups[catName] = [];
    }
    groups[catName].push(item);
  });

  // Construct grouped category list
  Object.keys(groups).forEach(catName => {
    msg += `[ CATEGORÍA: ${catName.toUpperCase()} ]\n\n`;

    groups[catName].forEach((item, itemIdx) => {
      const itemTotal = item.unitTotal * item.quantity;

      msg += `• *${item.quantity}x ${item.product.name}*\n`;
      
      if (item.selectedOptions && item.selectedOptions.length > 0) {
        item.selectedOptions.forEach(opt => {
          const values = Array.isArray(opt.value) ? opt.value : [opt.value];
          const hasOnlySi = values.length === 1 && values[0].label.toLowerCase() === 'sí';
          
          if (hasOnlySi) {
            const v = values[0];
            const isOmit = !v.extra_price || Number(v.extra_price) === 0;
            const txt = isOmit ? `Sin ${cleanOptHeader(opt.name).toLowerCase()}` : cleanOptHeader(opt.name);
            msg += `  - ${txt}${!isOmit && v.extra_price ? ` (+${f(v.extra_price)})` : ''}\n`;
          } else {
            const labels = values.map(v => {
              if (v.extra_price && Number(v.extra_price) > 0) {
                return `${v.label} (+${f(v.extra_price)})`;
              }
              return v.label;
            }).join(", ");
            const header = cleanOptHeader(opt.name);
            msg += `  - ${header ? header + ': ' : ''}${labels}\n`;
          }
        });
      }
      
      if (item.specialInstructions && item.specialInstructions.trim()) {
        msg += `  Nota: ${item.specialInstructions.trim()}\n`;
      }

      msg += `  Subtotal: ${f(itemTotal)}\n`;
      if (itemIdx < groups[catName].length - 1) {
        msg += `\n`;
      }
    });

    msg += `\n`;
  });

  msg += `${SEP}`;
  msg += `*TOTAL A PAGAR: ${f(total)} ${currency}*\n`;
  msg += `${SEP}`;

  if (generalNotes && generalNotes.trim()) {
    msg += `\nNotas: ${generalNotes.trim()}\n`;
  }

  return msg;
}
