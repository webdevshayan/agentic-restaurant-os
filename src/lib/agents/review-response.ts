/**
 * review-response — deterministic, template-based response drafts for
 * unanswered guest reviews. Keywords in the comment shape the follow-up
 * lines. Drafts are suggestions only; nothing is auto-posted.
 */

import { db } from "../db";
import { timeAgo } from "../format";

interface Draft {
  reviewId: string;
  reviewer: string;
  rating: number;
  receivedAt: string;
  draft: string;
}

function baseTemplate(rating: number, name: string): string {
  switch (rating) {
    case 5:
      return `Thank you so much, ${name}! We are thrilled your visit hit the mark. We will pass the kind words to the team, and we look forward to welcoming you back soon.`;
    case 4:
      return `Thanks for the thoughtful review, ${name}! We are glad you enjoyed your visit. If there is anything we could have done to make it a five, we would love to hear it.`;
    case 3:
      return `We appreciate the honest feedback, ${name}. It sounds like the visit was mixed, and we are already working on the details you mentioned. We hope to earn a higher score next time.`;
    default:
      return `${name}, we are truly sorry your experience fell short. This is not the standard we hold ourselves to. Our manager would like to make it right — please reach out and we will invite you back for a properly handled visit.`;
  }
}

function keywordLines(comment: string): string[] {
  const lines: string[] = [];
  const c = comment.toLowerCase();
  if (/(slow|wait|waited|long|delay)/.test(c)) {
    lines.push(
      "On timing: we are rebalancing the floor schedule so tickets leave the kitchen faster.",
    );
  }
  if (/(cold|lukewarm|undercooked|raw)/.test(c)) {
    lines.push(
      "On the food: we are tightening our pass checks so nothing leaves the kitchen below temperature.",
    );
  }
  if (/(noisy|loud|crowded|cramped)/.test(c)) {
    lines.push(
      "On the room: we are spacing out peak-hour seating to keep the dining room comfortable.",
    );
  }
  if (/(friendly|kind|attentive|great service|lovely)/.test(c)) {
    lines.push("We will also make sure the team members you mentioned hear the praise.");
  }
  return lines;
}

export async function runReviewResponse() {
  const reviews = await db.review.findMany({
    where: { response: null },
    orderBy: { createdAt: "desc" },
    take: 20,
  });

  const drafts: Draft[] = reviews.map((r) => {
    const parts = [
      baseTemplate(r.rating, r.customerName),
      ...keywordLines(r.comment),
    ];
    return {
      reviewId: r.id,
      reviewer: r.customerName,
      rating: r.rating,
      receivedAt: timeAgo(r.createdAt),
      draft: parts.join(" "),
    };
  });

  const avg =
    reviews.length > 0
      ? Math.round(
          (reviews.reduce((a, r) => a + r.rating, 0) / reviews.length) * 10,
        ) / 10
      : 0;

  return {
    summary: reviews.length
      ? `Drafted ${drafts.length} review response(s); average rating of the set is ${avg}/5. Drafts await staff approval.`
      : "No unanswered reviews to draft right now — inbox is clear.",
    data: { drafted: drafts.length, averageRating: avg, drafts },
  };
}
