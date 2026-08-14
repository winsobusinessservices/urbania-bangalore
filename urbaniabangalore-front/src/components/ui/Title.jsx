import { Wrap } from "./Wrap";
import { Eyebrow } from "./Eyebrow";

export function Title({ eyebrow, title, copy }) {
  return (
    <div className="py-[88px_0_53px] pt-[88px] pb-[53px]">
      <Wrap>
        <Eyebrow dark>{eyebrow}</Eyebrow>
        <h1 className="mb-[14px]">{title}</h1>
        {copy && (
          <p className="max-w-[510px] leading-[1.7] text-[14px] text-[#67716c]">
            {copy}
          </p>
        )}
      </Wrap>
    </div>
  );
}