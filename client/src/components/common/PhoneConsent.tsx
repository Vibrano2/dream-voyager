interface PhoneConsentProps {
    id: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
}

// Explicit, optional, unchecked-by-default marketing consent for phone /
// WhatsApp offers. Separate from contact about the enquiry or booking the
// visitor is submitting, which happens regardless of this choice.
const PhoneConsent = ({ id, checked, onChange }: PhoneConsentProps) => (
    <label htmlFor={id} className="flex items-start gap-3 text-sm text-slate-600 min-h-[44px] py-2 cursor-pointer">
        <input
            id={id}
            type="checkbox"
            checked={checked}
            onChange={(e) => onChange(e.target.checked)}
            className="w-5 h-5 mt-0.5 accent-[#F49129] flex-shrink-0"
        />
        <span>
            Optional: you may contact me by phone/WhatsApp about offers. Leave unchecked and we will
            only contact you about this request.
        </span>
    </label>
);

export default PhoneConsent;
