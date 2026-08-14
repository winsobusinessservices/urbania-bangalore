import { Wrap } from "../components/ui/Wrap";
import { SavariBtn } from "../components/ui/SavariBtn";
import { Eyebrow } from "../components/ui/Eyebrow";

export function NotFound() {
  return (
    <main className="py-[120px] bg-[#f4f1ea] min-h-[70vh] flex items-center justify-center text-center">
      <Wrap>
        <Eyebrow dark>404 ERROR</Eyebrow>
        <h1 className="text-[60px] m-0 mb-[16px] max-sm:text-[45px]">
          Page <em>Not Found</em>
        </h1>
        <p className="text-[15px] text-[#67716c] max-w-[450px] mx-auto leading-[1.7] mb-[35px]">
          We couldn't find the page you're looking for. It might have been moved
          or the link you followed may be broken.
        </p>
        <div className="flex justify-center">
          <SavariBtn to="/">Return to Homepage</SavariBtn>
        </div>
      </Wrap>
    </main>
  );
}
