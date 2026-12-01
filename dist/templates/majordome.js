export const bookingCancelledClient = {
    "id": "booking-cancelled-client",
    "project": "majordome",
    "name": "Booking cancelled (client)",
    "description": "Sent to the client when a booking is cancelled, by either side (F7.4); not sent when the client gave no address.",
    "theme": "majordome",
    "lang": "fr",
    "variables": [
        {
            "name": "clientFirstName",
            "description": "The client's first name.",
            "sample": "Léa"
        },
        {
            "name": "salonName",
            "description": "The salon's name as the pro wrote it.",
            "sample": "Atelier Léa"
        },
        {
            "name": "serviceName",
            "description": "The service booked.",
            "sample": "Pose gel"
        },
        {
            "name": "when",
            "description": "The start, Paris time: « jeudi 3 décembre à 14 h 00 ».",
            "sample": "jeudi 3 décembre à 14 h 00"
        },
        {
            "name": "refundAmount",
            "description": "The deposit, « 15 € », when Stripe refunds it (refund pending or refunded); empty otherwise, which leaves out the refund line.",
            "sample": "15 €"
        },
        {
            "name": "keptAmount",
            "description": "The deposit, « 15 € », when the salon keeps it; empty otherwise, which leaves out the « conservé » line.",
            "sample": ""
        }
    ],
    "subject": "Rendez-vous annulé",
    "footerReason": "Vous recevez cet e-mail parce qu'un rendez-vous a été réservé avec cette adresse sur Majordome.",
    "blocks": [
        {
            "type": "heading",
            "text": "Votre rendez-vous est annulé"
        },
        {
            "type": "paragraph",
            "content": "Bonjour {{clientFirstName}}, votre rendez-vous chez {{salonName}} ({{serviceName}}, {{when}}) est annulé."
        },
        {
            "type": "paragraph",
            "content": "Votre acompte de {{refundAmount}} vous est remboursé : comptez 5 à 10 jours ouvrés.",
            "when": "refundAmount"
        },
        {
            "type": "paragraph",
            "content": "Votre acompte est conservé.",
            "when": "keptAmount"
        }
    ]
};
export const bookingCancelledPro = {
    "id": "booking-cancelled-pro",
    "project": "majordome",
    "name": "Booking cancelled (pro)",
    "description": "Sent to the pro when the client cancels a booking (F7.4); never when the pro cancelled it.",
    "theme": "majordome",
    "lang": "fr",
    "variables": [
        {
            "name": "clientFirstName",
            "description": "The client's first name.",
            "sample": "Léa"
        },
        {
            "name": "serviceName",
            "description": "The service booked.",
            "sample": "Pose gel"
        },
        {
            "name": "when",
            "description": "The start, Paris time: « jeudi 3 décembre à 14 h 00 ».",
            "sample": "jeudi 3 décembre à 14 h 00"
        },
        {
            "name": "refundAmount",
            "description": "The deposit, « 15 € », when Stripe refunds it (refund pending or refunded); empty otherwise, which leaves out the refund line.",
            "sample": "15 €"
        },
        {
            "name": "keptAmount",
            "description": "The deposit, « 15 € », when the salon keeps it; empty otherwise, which leaves out the « conservé » line.",
            "sample": ""
        },
        {
            "name": "detailUrl",
            "description": "The booking's page in the pro's agenda.",
            "sample": "https://app.example.com/agenda/rdv/booking-1"
        }
    ],
    "subject": "{{clientFirstName}} a annulé son rendez-vous",
    "footerReason": "Vous recevez cet e-mail parce que vos rendez-vous passent par votre agenda Majordome.",
    "blocks": [
        {
            "type": "heading",
            "text": "Rendez-vous annulé"
        },
        {
            "type": "paragraph",
            "content": "{{clientFirstName}} a annulé son rendez-vous : {{serviceName}}, {{when}}. Le créneau est de nouveau libre."
        },
        {
            "type": "paragraph",
            "content": "Son acompte de {{refundAmount}} lui est remboursé.",
            "when": "refundAmount"
        },
        {
            "type": "paragraph",
            "content": "Son acompte de {{keptAmount}} est conservé.",
            "when": "keptAmount"
        },
        {
            "type": "button",
            "label": "Voir le rendez-vous",
            "url": "{{detailUrl}}"
        }
    ]
};
export const bookingConfirmed = {
    "id": "booking-confirmed",
    "project": "majordome",
    "name": "Booking confirmed (client)",
    "description": "Sent to the client when a booking is confirmed (F7.1); not sent when the client gave no address.",
    "theme": "majordome",
    "lang": "fr",
    "variables": [
        {
            "name": "clientFirstName",
            "description": "The client's first name.",
            "sample": "Léa"
        },
        {
            "name": "salonName",
            "description": "The salon's name as the pro wrote it.",
            "sample": "Atelier Léa"
        },
        {
            "name": "serviceName",
            "description": "The service booked.",
            "sample": "Pose gel"
        },
        {
            "name": "when",
            "description": "The start, Paris time: « jeudi 3 décembre à 14 h 00 ».",
            "sample": "jeudi 3 décembre à 14 h 00"
        },
        {
            "name": "address",
            "description": "The salon's address; empty when it has none, which leaves out the address line.",
            "sample": "12 rue des Lilas, 75011 Paris"
        },
        {
            "name": "price",
            "description": "The service's price: « 45 € », « 12,50 € ».",
            "sample": "45 €"
        },
        {
            "name": "depositLine",
            "description": "The deposit's state: « Sans acompte », « Acompte de 15 € payé », « Acompte de 15 € en attente », « Acompte conservé », « Acompte remboursé », « Acompte de 15 € en cours de remboursement ».",
            "sample": "Acompte de 15 € payé"
        },
        {
            "name": "noticeHours",
            "description": "The free-cancellation notice in hours; empty when the booking has no deposit, which leaves out the cancellation rule.",
            "sample": "48"
        },
        {
            "name": "ruleSalon",
            "description": "The salon's name trimmed, or « le salon » when it is blank.",
            "sample": "Atelier Léa"
        },
        {
            "name": "manageUrl",
            "description": "The client's link to manage the booking; empty when there is none, which leaves out both buttons.",
            "sample": "https://rdv.example.com/atelier-lea/rdv/booking-1.EXAMPLE-TOKEN-1234"
        }
    ],
    "subject": "Rendez-vous confirmé chez {{salonName}}",
    "footerReason": "Vous recevez cet e-mail parce qu'un rendez-vous a été réservé avec cette adresse sur Majordome.",
    "blocks": [
        {
            "type": "heading",
            "text": "Votre rendez-vous est confirmé"
        },
        {
            "type": "paragraph",
            "content": "Bonjour {{clientFirstName}}, votre rendez-vous chez {{salonName}} est confirmé."
        },
        {
            "type": "paragraph",
            "content": [
                {
                    "bold": "{{serviceName}}"
                },
                ", {{when}}"
            ]
        },
        {
            "type": "paragraph",
            "content": "Adresse : {{address}}",
            "when": "address"
        },
        {
            "type": "paragraph",
            "content": "Prix : {{price}}"
        },
        {
            "type": "paragraph",
            "content": "{{depositLine}}"
        },
        {
            "type": "note",
            "content": "Annulation gratuite jusqu'à {{noticeHours}} h avant : l'acompte vous est remboursé. Plus tard, ou en cas d'absence, il est conservé. Si {{ruleSalon}} annule, l'acompte vous est remboursé en totalité.",
            "when": "noticeHours"
        },
        {
            "type": "button",
            "label": "Gérer mon rendez-vous",
            "url": "{{manageUrl}}",
            "when": "manageUrl"
        },
        {
            "type": "button",
            "label": "Ajouter à mon calendrier",
            "url": "{{manageUrl}}.ics",
            "when": "manageUrl"
        }
    ]
};
export const bookingMovedClient = {
    "id": "booking-moved-client",
    "project": "majordome",
    "name": "Booking moved (client)",
    "description": "Sent to the client when a booking moves to another time (F7.3); not sent when the client gave no address.",
    "theme": "majordome",
    "lang": "fr",
    "variables": [
        {
            "name": "clientFirstName",
            "description": "The client's first name.",
            "sample": "Léa"
        },
        {
            "name": "salonName",
            "description": "The salon's name as the pro wrote it.",
            "sample": "Atelier Léa"
        },
        {
            "name": "serviceName",
            "description": "The service booked.",
            "sample": "Pose gel"
        },
        {
            "name": "previousWhen",
            "description": "The start before the move, Paris time; empty when unknown, which leaves out the « Avant » line.",
            "sample": "mardi 1er décembre à 9 h 30"
        },
        {
            "name": "when",
            "description": "The new start, Paris time: « jeudi 3 décembre à 14 h 00 ».",
            "sample": "jeudi 3 décembre à 14 h 00"
        },
        {
            "name": "address",
            "description": "The salon's address; empty when it has none, which leaves out the address line.",
            "sample": "12 rue des Lilas, 75011 Paris"
        },
        {
            "name": "manageUrl",
            "description": "The client's link to manage the booking; empty when there is none, which leaves out both buttons.",
            "sample": "https://rdv.example.com/atelier-lea/rdv/booking-1.EXAMPLE-TOKEN-1234"
        }
    ],
    "subject": "Rendez-vous déplacé",
    "footerReason": "Vous recevez cet e-mail parce qu'un rendez-vous a été réservé avec cette adresse sur Majordome.",
    "blocks": [
        {
            "type": "heading",
            "text": "Votre rendez-vous est déplacé"
        },
        {
            "type": "paragraph",
            "content": "Bonjour {{clientFirstName}}, votre rendez-vous chez {{salonName}} ({{serviceName}}) a changé d'horaire."
        },
        {
            "type": "paragraph",
            "content": "Avant : {{previousWhen}}",
            "when": "previousWhen"
        },
        {
            "type": "paragraph",
            "content": [
                {
                    "bold": "Désormais : {{when}}"
                }
            ]
        },
        {
            "type": "paragraph",
            "content": "Adresse : {{address}}",
            "when": "address"
        },
        {
            "type": "button",
            "label": "Gérer mon rendez-vous",
            "url": "{{manageUrl}}",
            "when": "manageUrl"
        },
        {
            "type": "button",
            "label": "Ajouter à mon calendrier",
            "url": "{{manageUrl}}.ics",
            "when": "manageUrl"
        }
    ]
};
export const bookingMovedPro = {
    "id": "booking-moved-pro",
    "project": "majordome",
    "name": "Booking moved (pro)",
    "description": "Sent to the pro when the client moves a booking (F7.3); never when the pro moved it.",
    "theme": "majordome",
    "lang": "fr",
    "variables": [
        {
            "name": "clientFirstName",
            "description": "The client's first name.",
            "sample": "Léa"
        },
        {
            "name": "serviceName",
            "description": "The service booked.",
            "sample": "Pose gel"
        },
        {
            "name": "previousWhen",
            "description": "The start before the move, Paris time; empty when unknown, which leaves out the « Avant » line.",
            "sample": "mardi 1er décembre à 9 h 30"
        },
        {
            "name": "when",
            "description": "The new start, Paris time: « jeudi 3 décembre à 14 h 00 ».",
            "sample": "jeudi 3 décembre à 14 h 00"
        },
        {
            "name": "detailUrl",
            "description": "The booking's page in the pro's agenda.",
            "sample": "https://app.example.com/agenda/rdv/booking-1"
        }
    ],
    "subject": "{{clientFirstName}} a déplacé son rendez-vous",
    "footerReason": "Vous recevez cet e-mail parce que vos rendez-vous passent par votre agenda Majordome.",
    "blocks": [
        {
            "type": "heading",
            "text": "Rendez-vous déplacé"
        },
        {
            "type": "paragraph",
            "content": "{{clientFirstName}} a déplacé son rendez-vous : {{serviceName}}."
        },
        {
            "type": "paragraph",
            "content": "Avant : {{previousWhen}}",
            "when": "previousWhen"
        },
        {
            "type": "paragraph",
            "content": [
                {
                    "bold": "Désormais : {{when}}"
                }
            ]
        },
        {
            "type": "button",
            "label": "Voir le rendez-vous",
            "url": "{{detailUrl}}"
        }
    ]
};
export const bookingNewPro = {
    "id": "booking-new-pro",
    "project": "majordome",
    "name": "New booking (pro)",
    "description": "Sent to the pro when a client books online (F7.2).",
    "theme": "majordome",
    "lang": "fr",
    "variables": [
        {
            "name": "clientName",
            "description": "The client's first name, then the initial of the last name when known: « Léa D. ».",
            "sample": "Léa D."
        },
        {
            "name": "when",
            "description": "The start, Paris time: « jeudi 3 décembre à 14 h 00 ».",
            "sample": "jeudi 3 décembre à 14 h 00"
        },
        {
            "name": "serviceName",
            "description": "The service booked.",
            "sample": "Pose gel"
        },
        {
            "name": "depositLine",
            "description": "The deposit's state: « Sans acompte », « Acompte de 15 € payé », « Acompte de 15 € en attente », « Acompte conservé », « Acompte remboursé », « Acompte de 15 € en cours de remboursement ».",
            "sample": "Acompte de 15 € payé"
        },
        {
            "name": "detailUrl",
            "description": "The booking's page in the pro's agenda.",
            "sample": "https://app.example.com/agenda/rdv/booking-1"
        }
    ],
    "subject": "Nouveau rendez-vous : {{clientName}}, {{when}}",
    "footerReason": "Vous recevez cet e-mail parce que vos rendez-vous passent par votre agenda Majordome.",
    "blocks": [
        {
            "type": "heading",
            "text": "Nouveau rendez-vous"
        },
        {
            "type": "paragraph",
            "content": "{{clientName}} a réservé en ligne, {{when}}."
        },
        {
            "type": "paragraph",
            "content": [
                {
                    "bold": "{{serviceName}}"
                }
            ]
        },
        {
            "type": "paragraph",
            "content": "{{depositLine}}"
        },
        {
            "type": "button",
            "label": "Voir le rendez-vous",
            "url": "{{detailUrl}}"
        }
    ]
};
export const faultRefundClient = {
    "id": "fault-refund-client",
    "project": "majordome",
    "name": "Slot not kept (client)",
    "description": "Sent to the client when the deposit payment arrived too late and is refunded (F13); not sent when the client gave no address.",
    "theme": "majordome",
    "lang": "fr",
    "variables": [
        {
            "name": "clientFirstName",
            "description": "The client's first name.",
            "sample": "Léa"
        },
        {
            "name": "when",
            "description": "The start, Paris time: « jeudi 3 décembre à 14 h 00 ».",
            "sample": "jeudi 3 décembre à 14 h 00"
        },
        {
            "name": "salonName",
            "description": "The salon's name as the pro wrote it.",
            "sample": "Atelier Léa"
        },
        {
            "name": "deposit",
            "description": "The deposit: « 15 € », « 12,50 € ».",
            "sample": "15 €"
        }
    ],
    "subject": "Créneau non gardé, acompte remboursé",
    "footerReason": "Vous recevez cet e-mail parce qu'un rendez-vous a été réservé avec cette adresse sur Majordome.",
    "blocks": [
        {
            "type": "heading",
            "text": "Votre créneau n'a pas été gardé"
        },
        {
            "type": "paragraph",
            "content": "Bonjour {{clientFirstName}}, votre paiement est arrivé trop tard : le créneau du {{when}} chez {{salonName}} n'a pas été gardé."
        },
        {
            "type": "paragraph",
            "content": "Votre acompte de {{deposit}} vous est remboursé : comptez 5 à 10 jours ouvrés."
        }
    ]
};
export const faultRefundPro = {
    "id": "fault-refund-pro",
    "project": "majordome",
    "name": "Deposit refunded, slot not kept (pro)",
    "description": "Sent to the pro when a client's deposit payment arrived too late and is refunded (F13).",
    "theme": "majordome",
    "lang": "fr",
    "variables": [
        {
            "name": "clientFirstName",
            "description": "The client's first name.",
            "sample": "Léa"
        },
        {
            "name": "when",
            "description": "The start, Paris time: « jeudi 3 décembre à 14 h 00 ».",
            "sample": "jeudi 3 décembre à 14 h 00"
        },
        {
            "name": "serviceName",
            "description": "The service booked.",
            "sample": "Pose gel"
        },
        {
            "name": "deposit",
            "description": "The deposit: « 15 € », « 12,50 € ».",
            "sample": "15 €"
        },
        {
            "name": "detailUrl",
            "description": "The booking's page in the pro's agenda.",
            "sample": "https://app.example.com/agenda/rdv/booking-1"
        }
    ],
    "subject": "Acompte remboursé à {{clientFirstName}}",
    "footerReason": "Vous recevez cet e-mail parce que vos rendez-vous passent par votre agenda Majordome.",
    "blocks": [
        {
            "type": "heading",
            "text": "Acompte remboursé"
        },
        {
            "type": "paragraph",
            "content": "Le paiement de {{clientFirstName}} est arrivé trop tard : le créneau du {{when}} ({{serviceName}}) n'a pas été gardé."
        },
        {
            "type": "paragraph",
            "content": "Son acompte de {{deposit}} lui est remboursé."
        },
        {
            "type": "button",
            "label": "Voir le rendez-vous",
            "url": "{{detailUrl}}"
        }
    ]
};
export const magicLink = {
    "id": "magic-link",
    "project": "majordome",
    "name": "Sign-in link",
    "description": "Sent when a pro asks to sign in to the Majordome app (F1.8); the link is valid 15 minutes, once.",
    "theme": "majordome",
    "lang": "fr",
    "variables": [
        {
            "name": "url",
            "description": "The one-time sign-in link.",
            "sample": "https://app.example.com/auth/verify?token=EXAMPLE-TOKEN-1234"
        }
    ],
    "subject": "Votre lien de connexion Majordome",
    "preheader": "Valable 15 minutes, une seule fois.",
    "blocks": [
        {
            "type": "heading",
            "text": "Votre lien de connexion"
        },
        {
            "type": "paragraph",
            "content": "Bonjour, touchez le bouton pour ouvrir votre espace Majordome."
        },
        {
            "type": "button",
            "label": "Me connecter",
            "url": "{{url}}"
        },
        {
            "type": "note",
            "content": "Le lien est valable 15 minutes et ne sert qu'une fois. Vous n'avez rien demandé ? Ignorez cet e-mail, rien ne sera créé."
        }
    ]
};
export const refundFailedPro = {
    "id": "refund-failed-pro",
    "project": "majordome",
    "name": "Refund failed (pro)",
    "description": "Sent to the pro when Stripe could not refund a deposit (F13).",
    "theme": "majordome",
    "lang": "fr",
    "variables": [
        {
            "name": "deposit",
            "description": "The deposit: « 15 € », « 12,50 € ».",
            "sample": "15 €"
        },
        {
            "name": "clientFirstName",
            "description": "The client's first name.",
            "sample": "Léa"
        },
        {
            "name": "serviceName",
            "description": "The service booked.",
            "sample": "Pose gel"
        },
        {
            "name": "when",
            "description": "The start, Paris time: « jeudi 3 décembre à 14 h 00 ».",
            "sample": "jeudi 3 décembre à 14 h 00"
        },
        {
            "name": "detailUrl",
            "description": "The booking's page in the pro's agenda.",
            "sample": "https://app.example.com/agenda/rdv/booking-1"
        }
    ],
    "subject": "Un remboursement n'a pas pu être fait",
    "footerReason": "Vous recevez cet e-mail parce que vos rendez-vous passent par votre agenda Majordome.",
    "blocks": [
        {
            "type": "heading",
            "text": "Un remboursement n'a pas pu être fait"
        },
        {
            "type": "paragraph",
            "content": "L'acompte de {{deposit}} de {{clientFirstName}} ({{serviceName}}, {{when}}) n'a pas pu être remboursé par Stripe."
        },
        {
            "type": "paragraph",
            "content": "Majordome réessaie chaque jour pendant 7 jours. Vous pouvez aussi réessayer depuis le rendez-vous."
        },
        {
            "type": "button",
            "label": "Voir le rendez-vous",
            "url": "{{detailUrl}}"
        }
    ]
};
export const templates = [bookingCancelledClient, bookingCancelledPro, bookingConfirmed, bookingMovedClient, bookingMovedPro, bookingNewPro, faultRefundClient, faultRefundPro, magicLink, refundFailedPro];
