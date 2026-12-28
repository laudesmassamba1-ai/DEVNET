import Link from "next/link";
import { FxIcon } from "@/components/flamme/FxIcon";
import { FlairTag } from "@/components/communities/FlairTag";
import type { PostWithAuthor } from "@/lib/types";

/** Où une publication a été écrite, son étiquette, et ce que l'équipe en a fait. */
export function PostPlace({ post, here }: { post: PostWithAuthor; /** On lit déjà cette communauté : son nom ne se répète pas. */ here?: string }) {
  const place = post.community && post.community.id !== here ? post.community : null;
  if (!place && !post.flair && !post.is_pinned && !post.locked && !post.state && !post.answer_id) return null;
  return (
    <>
      <p className="cm-place">
        {post.is_pinned ? <span data-pin=""><FxIcon name="pin" size={15} />Épinglée</span> : null}
        {place ? <Link href={`/communities/${place.slug}`}>{place.visibility === "private" ? <FxIcon name="lock" size={14} /> : null}{place.name}</Link> : null}
        {post.flair ? <FlairTag flair={post.flair} /> : null}
        {post.answer_id ? <span data-ok=""><FxIcon name="check" size={15} />Réponse trouvée</span> : null}
        {post.locked ? <span><FxIcon name="lock" size={14} />Commentaires fermés</span> : null}
      </p>
      {post.state === "attente" ? <p className="cm-state"><FxIcon name="timer" size={17} /><span>L&apos;équipe la relit avant de la publier. Toi seul la vois pour l&apos;instant.</span></p> : null}
      {post.state === "retire" ? <p className="cm-state" data-off=""><FxIcon name="shield" size={17} /><span>Retirée par l&apos;équipe{post.state_note ? ` : ${post.state_note}` : ""}</span></p> : null}
    </>
  );
}
