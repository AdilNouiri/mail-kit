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
export const bookingCancelledClientEn = {
    "id": "booking-cancelled-client-en",
    "project": "majordome",
    "name": "Booking cancelled (client) (English)",
    "description": "Sent to the client when a booking is cancelled, by either side (F7.4), in English; not sent when the client gave no address.",
    "theme": "majordome",
    "lang": "en",
    "variables": [
        {
            "name": "clientFirstName",
            "description": "The client's first name.",
            "sample": "Lea"
        },
        {
            "name": "salonName",
            "description": "The salon's name as the pro wrote it.",
            "sample": "Lea's Studio"
        },
        {
            "name": "serviceName",
            "description": "The service booked.",
            "sample": "Gel manicure"
        },
        {
            "name": "when",
            "description": "The start, Paris time: \"Thursday 3 December at 2:00 pm\".",
            "sample": "Thursday 3 December at 2:00 pm"
        },
        {
            "name": "refundAmount",
            "description": "The deposit, \"€15\", when Stripe refunds it (refund pending or refunded); empty otherwise, which leaves out the refund line.",
            "sample": "€15"
        },
        {
            "name": "keptAmount",
            "description": "The deposit, \"€15\", when the salon keeps it; empty otherwise, which leaves out the \"kept\" line.",
            "sample": ""
        }
    ],
    "subject": "Booking cancelled",
    "footerReason": "You are receiving this email because a booking was made with this address on Majordome.",
    "blocks": [
        {
            "type": "heading",
            "text": "Your booking is cancelled"
        },
        {
            "type": "paragraph",
            "content": "Hello {{clientFirstName}}, your booking at {{salonName}} ({{serviceName}}, {{when}}) is cancelled."
        },
        {
            "type": "paragraph",
            "content": "Your {{refundAmount}} deposit is being refunded: allow 5 to 10 business days.",
            "when": "refundAmount"
        },
        {
            "type": "paragraph",
            "content": "Your deposit is kept.",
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
export const bookingCancelledProEn = {
    "id": "booking-cancelled-pro-en",
    "project": "majordome",
    "name": "Booking cancelled (pro) (English)",
    "description": "Sent to the pro when the client cancels a booking (F7.4), in English; never when the pro cancelled it.",
    "theme": "majordome",
    "lang": "en",
    "variables": [
        {
            "name": "clientFirstName",
            "description": "The client's first name.",
            "sample": "Lea"
        },
        {
            "name": "serviceName",
            "description": "The service booked.",
            "sample": "Gel manicure"
        },
        {
            "name": "when",
            "description": "The start, Paris time: \"Thursday 3 December at 2:00 pm\".",
            "sample": "Thursday 3 December at 2:00 pm"
        },
        {
            "name": "refundAmount",
            "description": "The deposit, \"€15\", when Stripe refunds it (refund pending or refunded); empty otherwise, which leaves out the refund line.",
            "sample": "€15"
        },
        {
            "name": "keptAmount",
            "description": "The deposit, \"€15\", when the salon keeps it; empty otherwise, which leaves out the \"kept\" line.",
            "sample": ""
        },
        {
            "name": "detailUrl",
            "description": "The booking's page in the pro's agenda.",
            "sample": "https://app.example.com/agenda/rdv/booking-1"
        }
    ],
    "subject": "{{clientFirstName}} cancelled their booking",
    "footerReason": "You are receiving this email because your bookings go through your Majordome agenda.",
    "blocks": [
        {
            "type": "heading",
            "text": "Booking cancelled"
        },
        {
            "type": "paragraph",
            "content": "{{clientFirstName}} cancelled their booking: {{serviceName}}, {{when}}. The slot is free again."
        },
        {
            "type": "paragraph",
            "content": "Their {{refundAmount}} deposit is being refunded.",
            "when": "refundAmount"
        },
        {
            "type": "paragraph",
            "content": "Their {{keptAmount}} deposit is kept.",
            "when": "keptAmount"
        },
        {
            "type": "button",
            "label": "View the booking",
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
export const bookingConfirmedEn = {
    "id": "booking-confirmed-en",
    "project": "majordome",
    "name": "Booking confirmed (client) (English)",
    "description": "Sent to the client when a booking is confirmed (F7.1), in English; not sent when the client gave no address.",
    "theme": "majordome",
    "lang": "en",
    "variables": [
        {
            "name": "clientFirstName",
            "description": "The client's first name.",
            "sample": "Lea"
        },
        {
            "name": "salonName",
            "description": "The salon's name as the pro wrote it.",
            "sample": "Lea's Studio"
        },
        {
            "name": "serviceName",
            "description": "The service booked.",
            "sample": "Gel manicure"
        },
        {
            "name": "when",
            "description": "The start, Paris time: \"Thursday 3 December at 2:00 pm\".",
            "sample": "Thursday 3 December at 2:00 pm"
        },
        {
            "name": "address",
            "description": "The salon's address; empty when it has none, which leaves out the address line.",
            "sample": "12 rue des Lilas, 75011 Paris"
        },
        {
            "name": "price",
            "description": "The service's price: \"€45\", \"€12.50\".",
            "sample": "€45"
        },
        {
            "name": "depositLine",
            "description": "The deposit's state: \"No deposit\", \"Deposit of €15 paid\", \"Deposit of €15 pending\", \"Deposit kept\", \"Deposit refunded\", \"Deposit of €15 being refunded\".",
            "sample": "Deposit of €15 paid"
        },
        {
            "name": "noticeHours",
            "description": "The free-cancellation notice in hours; empty when the booking has no deposit, which leaves out the cancellation rule.",
            "sample": "48"
        },
        {
            "name": "ruleSalon",
            "description": "The salon's name trimmed, or \"the salon\" when it is blank.",
            "sample": "Lea's Studio"
        },
        {
            "name": "manageUrl",
            "description": "The client's link to manage the booking; empty when there is none, which leaves out both buttons.",
            "sample": "https://rdv.example.com/atelier-lea/rdv/booking-1.EXAMPLE-TOKEN-1234"
        }
    ],
    "subject": "Booking confirmed at {{salonName}}",
    "footerReason": "You are receiving this email because a booking was made with this address on Majordome.",
    "blocks": [
        {
            "type": "heading",
            "text": "Your booking is confirmed"
        },
        {
            "type": "paragraph",
            "content": "Hello {{clientFirstName}}, your booking at {{salonName}} is confirmed."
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
            "content": "Address: {{address}}",
            "when": "address"
        },
        {
            "type": "paragraph",
            "content": "Price: {{price}}"
        },
        {
            "type": "paragraph",
            "content": "{{depositLine}}"
        },
        {
            "type": "note",
            "content": "Free cancellation up to {{noticeHours}} hours before: your deposit is refunded. Later, or if you don't show up, it is kept. If {{ruleSalon}} cancels, your deposit is refunded in full.",
            "when": "noticeHours"
        },
        {
            "type": "button",
            "label": "Manage my booking",
            "url": "{{manageUrl}}",
            "when": "manageUrl"
        },
        {
            "type": "button",
            "label": "Add to my calendar",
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
export const bookingMovedClientEn = {
    "id": "booking-moved-client-en",
    "project": "majordome",
    "name": "Booking moved (client) (English)",
    "description": "Sent to the client when a booking moves to another time (F7.3), in English; not sent when the client gave no address.",
    "theme": "majordome",
    "lang": "en",
    "variables": [
        {
            "name": "clientFirstName",
            "description": "The client's first name.",
            "sample": "Lea"
        },
        {
            "name": "salonName",
            "description": "The salon's name as the pro wrote it.",
            "sample": "Lea's Studio"
        },
        {
            "name": "serviceName",
            "description": "The service booked.",
            "sample": "Gel manicure"
        },
        {
            "name": "previousWhen",
            "description": "The start before the move, Paris time; empty when unknown, which leaves out the \"Before\" line.",
            "sample": "Tuesday 1 December at 9:30 am"
        },
        {
            "name": "when",
            "description": "The new start, Paris time: \"Thursday 3 December at 2:00 pm\".",
            "sample": "Thursday 3 December at 2:00 pm"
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
    "subject": "Booking moved",
    "footerReason": "You are receiving this email because a booking was made with this address on Majordome.",
    "blocks": [
        {
            "type": "heading",
            "text": "Your booking has moved"
        },
        {
            "type": "paragraph",
            "content": "Hello {{clientFirstName}}, your booking at {{salonName}} ({{serviceName}}) has a new time."
        },
        {
            "type": "paragraph",
            "content": "Before: {{previousWhen}}",
            "when": "previousWhen"
        },
        {
            "type": "paragraph",
            "content": [
                {
                    "bold": "Now: {{when}}"
                }
            ]
        },
        {
            "type": "paragraph",
            "content": "Address: {{address}}",
            "when": "address"
        },
        {
            "type": "button",
            "label": "Manage my booking",
            "url": "{{manageUrl}}",
            "when": "manageUrl"
        },
        {
            "type": "button",
            "label": "Add to my calendar",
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
export const bookingMovedProEn = {
    "id": "booking-moved-pro-en",
    "project": "majordome",
    "name": "Booking moved (pro) (English)",
    "description": "Sent to the pro when the client moves a booking (F7.3), in English; never when the pro moved it.",
    "theme": "majordome",
    "lang": "en",
    "variables": [
        {
            "name": "clientFirstName",
            "description": "The client's first name.",
            "sample": "Lea"
        },
        {
            "name": "serviceName",
            "description": "The service booked.",
            "sample": "Gel manicure"
        },
        {
            "name": "previousWhen",
            "description": "The start before the move, Paris time; empty when unknown, which leaves out the \"Before\" line.",
            "sample": "Tuesday 1 December at 9:30 am"
        },
        {
            "name": "when",
            "description": "The new start, Paris time: \"Thursday 3 December at 2:00 pm\".",
            "sample": "Thursday 3 December at 2:00 pm"
        },
        {
            "name": "detailUrl",
            "description": "The booking's page in the pro's agenda.",
            "sample": "https://app.example.com/agenda/rdv/booking-1"
        }
    ],
    "subject": "{{clientFirstName}} moved their booking",
    "footerReason": "You are receiving this email because your bookings go through your Majordome agenda.",
    "blocks": [
        {
            "type": "heading",
            "text": "Booking moved"
        },
        {
            "type": "paragraph",
            "content": "{{clientFirstName}} moved their booking: {{serviceName}}."
        },
        {
            "type": "paragraph",
            "content": "Before: {{previousWhen}}",
            "when": "previousWhen"
        },
        {
            "type": "paragraph",
            "content": [
                {
                    "bold": "Now: {{when}}"
                }
            ]
        },
        {
            "type": "button",
            "label": "View the booking",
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
export const bookingNewProEn = {
    "id": "booking-new-pro-en",
    "project": "majordome",
    "name": "New booking (pro) (English)",
    "description": "Sent to the pro when a client books online (F7.2), in English.",
    "theme": "majordome",
    "lang": "en",
    "variables": [
        {
            "name": "clientName",
            "description": "The client's first name, then the initial of the last name when known: \"Lea D.\".",
            "sample": "Lea D."
        },
        {
            "name": "when",
            "description": "The start, Paris time: \"Thursday 3 December at 2:00 pm\".",
            "sample": "Thursday 3 December at 2:00 pm"
        },
        {
            "name": "serviceName",
            "description": "The service booked.",
            "sample": "Gel manicure"
        },
        {
            "name": "depositLine",
            "description": "The deposit's state: \"No deposit\", \"Deposit of €15 paid\", \"Deposit of €15 pending\", \"Deposit kept\", \"Deposit refunded\", \"Deposit of €15 being refunded\".",
            "sample": "Deposit of €15 paid"
        },
        {
            "name": "detailUrl",
            "description": "The booking's page in the pro's agenda.",
            "sample": "https://app.example.com/agenda/rdv/booking-1"
        }
    ],
    "subject": "New booking: {{clientName}}, {{when}}",
    "footerReason": "You are receiving this email because your bookings go through your Majordome agenda.",
    "blocks": [
        {
            "type": "heading",
            "text": "New booking"
        },
        {
            "type": "paragraph",
            "content": "{{clientName}} booked online, {{when}}."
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
            "label": "View the booking",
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
export const faultRefundClientEn = {
    "id": "fault-refund-client-en",
    "project": "majordome",
    "name": "Slot not kept (client) (English)",
    "description": "Sent to the client when the deposit payment arrived too late and is refunded (F13), in English; not sent when the client gave no address.",
    "theme": "majordome",
    "lang": "en",
    "variables": [
        {
            "name": "clientFirstName",
            "description": "The client's first name.",
            "sample": "Lea"
        },
        {
            "name": "when",
            "description": "The start, Paris time: \"Thursday 3 December at 2:00 pm\".",
            "sample": "Thursday 3 December at 2:00 pm"
        },
        {
            "name": "salonName",
            "description": "The salon's name as the pro wrote it.",
            "sample": "Lea's Studio"
        },
        {
            "name": "deposit",
            "description": "The deposit: \"€15\", \"€12.50\".",
            "sample": "€15"
        }
    ],
    "subject": "Slot not kept, deposit refunded",
    "footerReason": "You are receiving this email because a booking was made with this address on Majordome.",
    "blocks": [
        {
            "type": "heading",
            "text": "Your slot was not kept"
        },
        {
            "type": "paragraph",
            "content": "Hello {{clientFirstName}}, your payment arrived too late: the slot on {{when}} at {{salonName}} was not kept."
        },
        {
            "type": "paragraph",
            "content": "Your {{deposit}} deposit is being refunded: allow 5 to 10 business days."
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
export const faultRefundProEn = {
    "id": "fault-refund-pro-en",
    "project": "majordome",
    "name": "Deposit refunded, slot not kept (pro) (English)",
    "description": "Sent to the pro when a client's deposit payment arrived too late and is refunded (F13), in English.",
    "theme": "majordome",
    "lang": "en",
    "variables": [
        {
            "name": "clientFirstName",
            "description": "The client's first name.",
            "sample": "Lea"
        },
        {
            "name": "when",
            "description": "The start, Paris time: \"Thursday 3 December at 2:00 pm\".",
            "sample": "Thursday 3 December at 2:00 pm"
        },
        {
            "name": "serviceName",
            "description": "The service booked.",
            "sample": "Gel manicure"
        },
        {
            "name": "deposit",
            "description": "The deposit: \"€15\", \"€12.50\".",
            "sample": "€15"
        },
        {
            "name": "detailUrl",
            "description": "The booking's page in the pro's agenda.",
            "sample": "https://app.example.com/agenda/rdv/booking-1"
        }
    ],
    "subject": "Deposit refunded to {{clientFirstName}}",
    "footerReason": "You are receiving this email because your bookings go through your Majordome agenda.",
    "blocks": [
        {
            "type": "heading",
            "text": "Deposit refunded"
        },
        {
            "type": "paragraph",
            "content": "{{clientFirstName}}'s payment arrived too late: the slot on {{when}} ({{serviceName}}) was not kept."
        },
        {
            "type": "paragraph",
            "content": "Their {{deposit}} deposit is being refunded."
        },
        {
            "type": "button",
            "label": "View the booking",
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
export const magicLinkEn = {
    "id": "magic-link-en",
    "project": "majordome",
    "name": "Sign-in link (English)",
    "description": "Sent when a pro asks to sign in to the Majordome app (F1.8), in English; the link is valid 15 minutes, once.",
    "theme": "majordome",
    "lang": "en",
    "variables": [
        {
            "name": "url",
            "description": "The one-time sign-in link.",
            "sample": "https://app.example.com/auth/verify?token=EXAMPLE-TOKEN-1234"
        }
    ],
    "subject": "Your Majordome sign-in link",
    "preheader": "Valid for 15 minutes, one use only.",
    "blocks": [
        {
            "type": "heading",
            "text": "Your sign-in link"
        },
        {
            "type": "paragraph",
            "content": "Hello, tap the button to open your Majordome space."
        },
        {
            "type": "button",
            "label": "Sign in",
            "url": "{{url}}"
        },
        {
            "type": "note",
            "content": "The link is valid for 15 minutes and works once. Didn't ask for it? Ignore this email, nothing will be created."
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
export const refundFailedProEn = {
    "id": "refund-failed-pro-en",
    "project": "majordome",
    "name": "Refund failed (pro) (English)",
    "description": "Sent to the pro when Stripe could not refund a deposit (F13), in English.",
    "theme": "majordome",
    "lang": "en",
    "variables": [
        {
            "name": "deposit",
            "description": "The deposit: \"€15\", \"€12.50\".",
            "sample": "€15"
        },
        {
            "name": "clientFirstName",
            "description": "The client's first name.",
            "sample": "Lea"
        },
        {
            "name": "serviceName",
            "description": "The service booked.",
            "sample": "Gel manicure"
        },
        {
            "name": "when",
            "description": "The start, Paris time: \"Thursday 3 December at 2:00 pm\".",
            "sample": "Thursday 3 December at 2:00 pm"
        },
        {
            "name": "detailUrl",
            "description": "The booking's page in the pro's agenda.",
            "sample": "https://app.example.com/agenda/rdv/booking-1"
        }
    ],
    "subject": "A refund could not be made",
    "footerReason": "You are receiving this email because your bookings go through your Majordome agenda.",
    "blocks": [
        {
            "type": "heading",
            "text": "A refund could not be made"
        },
        {
            "type": "paragraph",
            "content": "Stripe could not refund {{clientFirstName}}'s {{deposit}} deposit ({{serviceName}}, {{when}})."
        },
        {
            "type": "paragraph",
            "content": "Majordome retries every day for 7 days. You can also retry from the booking."
        },
        {
            "type": "button",
            "label": "View the booking",
            "url": "{{detailUrl}}"
        }
    ]
};
export const templates = [bookingCancelledClient, bookingCancelledClientEn, bookingCancelledPro, bookingCancelledProEn, bookingConfirmed, bookingConfirmedEn, bookingMovedClient, bookingMovedClientEn, bookingMovedPro, bookingMovedProEn, bookingNewPro, bookingNewProEn, faultRefundClient, faultRefundClientEn, faultRefundPro, faultRefundProEn, magicLink, magicLinkEn, refundFailedPro, refundFailedProEn];
